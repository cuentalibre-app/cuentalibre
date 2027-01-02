import type { Contact, ContactRole } from "@cuentalibre/contracts";
import { createCollection } from "@/data/collection";
import { syncCollection } from "@/data/sync";
import { initialClients, initialSuppliers } from "@/mocks/contacts";

/** Clients and suppliers. Changes apply instantly and are sent to the backend (see `@/data`). */
const contacts = {
  client: createCollection<Contact>("clients", initialClients),
  supplier: createCollection<Contact>("suppliers", initialSuppliers),
};
syncCollection("clients", contacts.client);
syncCollection("suppliers", contacts.supplier);

export function useContacts(role: ContactRole): Contact[] {
  return contacts[role].use();
}

export const contactsStore = {
  get: (role: ContactRole, id: string) => contacts[role].get(id),
  all: (role: ContactRole) => contacts[role].all(),
  add: (role: ContactRole, contact: Contact) => contacts[role].add(contact),
  update: (role: ContactRole, id: string, changes: Partial<Contact>) => contacts[role].update(id, changes),
  classify: (selected: string[], clientType: NonNullable<Contact["clientType"]>) => {
    // In batches, well under the commands the sync endpoint accepts per request.
    for (let i = 0; i < selected.length; i += 500)
      void contacts.client.updateMany(new Set(selected.slice(i, i + 500)), { clientType });
  },
  remove: (role: ContactRole, id: string) => contacts[role].remove(id),
};
