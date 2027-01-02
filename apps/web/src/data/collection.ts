import { send } from "./backend";
import type { Command, Entity } from "./commands";
import { createStore } from "./store";

/** Changes to other stores, already applied, that are saved or rejected with a record's. */
export interface Linked {
  commands: Command[];
  undo: () => void;
}

export interface Collection<T extends { id: string }> {
  all: () => T[];
  get: (id: string) => T | undefined;
  /** Subscribes the component to the whole collection. */
  use: () => T[];
  add: (item: T, linked?: Linked) => Promise<void>;
  update: (id: string, changes: Partial<T>, linked?: Linked) => Promise<void>;
  updateMany: (ids: Set<string>, changes: Partial<T>) => Promise<void>;
  remove: (id: string, linked?: Linked) => Promise<void>;
  /**
   * Puts a record in place, new or replacing its current version, and sends
   * the given commands instead of a plain create or update: for changes with
   * legal effects, such as issuing an invoice. A rejection restores the record.
   */
  write: (item: T, commands: Command[]) => Promise<void>;
  /** Takes the server's version of a record, without sending anything back. */
  receive: (item: T) => void;
  /** Drops a record the server deleted, without sending anything back. */
  forget: (id: string) => void;
  /** Replaces every record with the server's, e.g. after downloading the workspace. */
  replace: (items: T[]) => void;
  subscribe: (listener: () => void) => () => void;
}

/**
 * A collection of records kept in memory, written through create, update and
 * delete commands. Changes apply at once; if the backend rejects one, only that
 * record goes back to how it was, so other changes made meanwhile survive.
 */
export function createCollection<T extends { id: string }>(
  entity: Entity,
  initial: T[],
  /** Where new records go: lists that show the newest first keep them at the start. */
  { addAt = "end" }: { addAt?: "start" | "end" } = {},
): Collection<T> {
  const store = createStore(initial);
  const items = store.get;
  const set = store.set;

  const insert = (item: T) => (addAt === "start" ? [item, ...items()] : [...items(), item]);

  function updateMany(ids: Set<string>, changes: Partial<T>, linked?: Linked) {
    const previous = new Map<string, Partial<T>>();
    const keys = Object.keys(changes) as (keyof T)[];
    set(
      items().map((item) => {
        if (!ids.has(item.id)) return item;
        const fields: Partial<T> = {};
        for (const key of keys) fields[key] = item[key];
        previous.set(item.id, fields);
        return { ...item, ...changes };
      }),
    );
    return send(
      [
        ...[...previous.keys()].map((id): Command => ({ type: "update", entity, id, changes })),
        ...(linked?.commands ?? []),
      ],
      () => {
        linked?.undo();
        set(items().map((item) => (previous.has(item.id) ? { ...item, ...previous.get(item.id) } : item)));
      },
    );
  }

  return {
    all: items,
    get: (id) => items().find((item) => item.id === id),
    use: store.use,
    subscribe: store.subscribe,

    receive(item) {
      const known = items().some((other) => other.id === item.id);
      set(known ? items().map((other) => (other.id === item.id ? item : other)) : insert(item));
    },

    forget(id) {
      if (items().some((item) => item.id === id)) set(items().filter((item) => item.id !== id));
    },

    replace: set,

    add(item, linked) {
      set(insert(item));
      return send([{ type: "create", entity, data: item }, ...(linked?.commands ?? [])], () => {
        linked?.undo();
        set(items().filter((other) => other.id !== item.id));
      });
    },

    update: (id, changes, linked) => updateMany(new Set([id]), changes, linked),
    updateMany: (ids, changes) => updateMany(ids, changes),

    write(item, commands) {
      const before = items().find((other) => other.id === item.id);
      set(before ? items().map((other) => (other.id === item.id ? item : other)) : insert(item));
      return send(commands, () => {
        if (!before) set(items().filter((other) => other.id !== item.id));
        else set(items().map((other) => (other.id === item.id ? before : other)));
      });
    },

    remove(id, linked) {
      const index = items().findIndex((item) => item.id === id);
      if (index < 0) return Promise.resolve();
      const removed = items()[index]!;
      set(items().filter((item) => item.id !== id));
      return send([{ type: "delete", entity, id }, ...(linked?.commands ?? [])], () => {
        linked?.undo();
        if (items().some((item) => item.id === id)) return;
        const next = [...items()];
        next.splice(Math.min(index, next.length), 0, removed);
        set(next);
      });
    },
  };
}
