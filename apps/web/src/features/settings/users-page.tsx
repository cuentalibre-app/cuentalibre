import { t } from "@/i18n";
import { useTranslation } from "react-i18next";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { MailCheck, MoreHorizontal, Pencil, Plus, Power, Send, Trash2, UserRound } from "lucide-react";
import { newId } from "@cuentalibre/core";
import type { CompanyUser, UserKind, UserRole } from "@cuentalibre/contracts";
import { Badge, type BadgeProps } from "@cuentalibre/ui/components/badge";
import { Button } from "@cuentalibre/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@cuentalibre/ui/components/dialog";
import { DropdownMenuTrigger } from "@cuentalibre/ui/components/dropdown-menu";
import { Input } from "@cuentalibre/ui/components/input";
import { SegmentedControl } from "@cuentalibre/ui/components/segmented-control";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { cn } from "@cuentalibre/ui/lib/cn";
import { table } from "@cuentalibre/ui/lib/table";
import { currentBackend } from "@/data/backend";
import { sessionState } from "@/features/auth/session";
import { Field, GroupedSelect } from "@/features/sales/form-fields";
import { ActionsMenu, EmptyState, IconAction, type Action } from "@/features/sales/list-parts";
import { formatDate } from "@/lib/format";
import { ConfirmDialog, SettingsHeader } from "./settings-parts";
import { useUserSettings } from "./user-store";
import { isExpired, ROLES, roleLabel, toCompanyUser, useUsers, usersStore } from "./users-store";
import { Page, WithHelpTip } from "@/components/page";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const KINDS: { value: UserKind; label: string }[] = [
  {
    value: "member",
    get label() {
      return t("settings.users.kinds.memberLabel");
    },
  },
  {
    value: "advisor",
    get label() {
      return t("settings.users.kinds.advisorLabel");
    },
  },
];

// Fixed widths so the users and advisors tables line up
const COLUMNS = [
  {
    get label() {
      return t("settings.users.user");
    },
    width: undefined,
  },
  {
    get label() {
      return t("settings.users.accessBusiness");
    },
    width: "w-40",
  },
  {
    get label() {
      return t("settings.users.access");
    },
    width: "w-36",
    demoOnly: true,
  },
  {
    get label() {
      return t("settings.users.date");
    },
    width: "w-36",
  },
  {
    get label() {
      return t("settings.users.role");
    },
    width: "w-36",
  },
];

function accessStatus(user: CompanyUser): { label: string; tone: BadgeProps["tone"] } {
  if (!user.enabled) return { label: t("settings.users.accessStatus.label"), tone: "neutral" };
  if (isExpired(user)) return { label: t("settings.users.accessStatus.label2"), tone: "danger" };
  if (user.invited) return { label: t("settings.users.accessStatus.pending"), tone: "warning" };
  return { label: t("common.active"), tone: "success" };
}

/** "17 oct 2026, 19:29" */
function formatAccess(at: string | null): string {
  if (!at) return t("settings.apiKeys.expiry.neverLabel");
  const [date, time] = at.split("T");
  return `${formatDate(date!)}, ${time!.slice(0, 5)}`;
}

function UserDialog({
  open,
  onOpenChange,
  user,
  kind,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: CompanyUser | null;
  /** Kind of a new user, from the table it was created from. */
  kind: UserKind;
}) {
  const { t } = useTranslation();
  const users = useUsers();
  const [form, setForm] = useState({
    kind: user?.kind ?? kind,
    name: user?.name ?? "",
    email: user?.email ?? "",
    role: user?.role ?? ("standard" as UserRole),
    expiresOn: user?.expiresOn ?? "",
  });
  const [submitted, setSubmitted] = useState(false);
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }));
  const owner = user?.owner ?? false;
  // Only invitations can change address: an active user signs in with it
  const emailLocked = user !== null && !user.invited;

  const email = form.email.trim().toLowerCase();
  const errors = {
    name: form.name.trim() ? undefined : t("settings.users.errors.name"),
    email: !email
      ? t("settings.users.errors.email")
      : !EMAIL_RE.test(email)
        ? t("settings.users.errors.email2")
        : users.some((u) => u.id !== user?.id && u.email.toLowerCase() === email)
          ? t("settings.users.errors.user")
          : undefined,
  };

  const save = () => {
    setSubmitted(true);
    if (errors.name || errors.email) return;
    const values = {
      kind: owner ? "member" : form.kind,
      name: form.name.trim(),
      email,
      role: owner ? "admin" : form.role,
      expiresOn: owner ? null : form.expiresOn || null,
    } satisfies Partial<CompanyUser>;
    if (user) usersStore.updateUser(user.id, values);
    else
      usersStore.addUser({
        id: newId(),
        ...values,
        enabled: true,
        invited: true,
        lastAccessAt: null,
      });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogTitle>
          {user ? t("settings.users.userDialog.editUser") : t("settings.users.userDialog.newUser")}
        </DialogTitle>
        <DialogDescription>
          {user ? t("settings.users.userDialog.role") : t("settings.users.userDialog.dialogDescription")}
        </DialogDescription>
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          {!owner && (
            <SegmentedControl
              label={t("settings.users.userDialog.typeAccess")}
              options={KINDS}
              value={form.kind}
              onChange={(v) => set("kind", v)}
              className="self-start"
            />
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("common.name")} required error={submitted ? errors.name : undefined}>
              {(p) => (
                <Input
                  {...p}
                  autoFocus
                  value={form.name}
                  placeholder={
                    form.kind === "advisor"
                      ? t("settings.users.userDialog.placeholder")
                      : t("settings.users.userDialog.namePlaceholder")
                  }
                  onChange={(e) => set("name", e.target.value)}
                />
              )}
            </Field>
            <Field
              label={t("common.email")}
              required
              error={submitted ? errors.email : undefined}
              hint={emailLocked ? t("settings.users.userDialog.hint") : undefined}
            >
              {(p) => (
                <Input
                  {...p}
                  type="email"
                  value={form.email}
                  disabled={emailLocked}
                  spellCheck={false}
                  onChange={(e) => set("email", e.target.value)}
                />
              )}
            </Field>
          </div>
          <Field
            label={t("settings.users.userDialog.role2")}
            hint={owner ? t("settings.users.userDialog.businessHint") : ROLES.find((r) => r.value === form.role)?.hint}
          >
            {(p) => (
              <GroupedSelect
                {...p}
                value={owner ? "admin" : form.role}
                disabled={owner}
                onChange={(v) => set("role", v as UserRole)}
                groups={[{ options: ROLES }]}
              />
            )}
          </Field>
          {!owner && (
            <Field label={t("settings.users.userDialog.date")} hint={t("settings.users.userDialog.accessHint")}>
              {(p) => (
                <Input
                  {...p}
                  type="date"
                  value={form.expiresOn}
                  onChange={(e) => set("expiresOn", e.target.value)}
                  className="sm:w-48"
                />
              )}
            </Field>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="secondary">{t("common.cancel")}</Button>
            </DialogClose>
            <Button type="submit">{user ? t("common.save") : t("settings.users.userDialog.send")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function UsersTable({
  title,
  description,
  users,
  empty,
  actions,
  onEdit,
  index,
  readOnly = false,
}: {
  title: string;
  /** Explanation behind a help icon beside the title. */
  description?: string;
  users: CompanyUser[];
  empty: { message: string; hint: string; action?: ReactNode };
  actions: (user: CompanyUser) => Action[][];
  onEdit: (user: CompanyUser) => void;
  index: number;
  /** Signed in, members can't be managed yet, and the last access isn't tracked. */
  readOnly?: boolean;
}) {
  const { t } = useTranslation();
  const you = useUserSettings().profile.email.toLowerCase();
  const columns = COLUMNS.filter((c) => !(readOnly && c.demoOnly));
  const menu = (u: CompanyUser, size: string) => (
    <ActionsMenu
      groups={actions(u)}
      trigger={
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("settings.users.menu.ariaLabel", { name: u.name })}
            className={size}
          >
            <MoreHorizontal strokeWidth={1.8} aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
      }
    />
  );

  return (
    <section
      aria-label={title}
      className="flex animate-rise-in flex-col gap-3"
      style={{ "--i": index } as CSSProperties}
    >
      <h2 className="m-0 text-lg font-semibold tracking-tight">
        {description ? <WithHelpTip text={title} help={description} /> : title}
      </h2>

      {users.length === 0 ? (
        <div className="surface">
          <EmptyState {...empty} />
        </div>
      ) : (
        <>
          <div className="relative hidden overflow-x-auto surface lg:block">
            <table className="w-full min-w-[56rem] table-fixed border-collapse">
              <thead>
                <tr className={table.headRow}>
                  {columns.map((c) => (
                    <th key={c.label} scope="col" className={cn(table.th, c.width)}>
                      {c.label}
                    </th>
                  ))}
                  {!readOnly && (
                    <th scope="col" className={cn(table.th, "w-24")}>
                      <span className="sr-only">{t("settings.users.usersTable.operations")}</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {users.map((u, i) => {
                  const status = accessStatus(u);
                  return (
                    <tr key={u.id} className={cn(table.row, "animate-row-in")} style={{ "--i": i } as CSSProperties}>
                      <td className={table.td}>
                        <span className="flex min-w-0 flex-col">
                          <span className="flex min-w-0 items-center gap-2 font-medium">
                            <span className="truncate">{u.name}</span>
                            {u.email.toLowerCase() === you && (
                              <span className="shrink-0 text-xs font-normal text-muted-foreground">
                                {t("settings.users.usersTable.message")}
                              </span>
                            )}
                          </span>
                          <span className="truncate text-sm text-muted-foreground">{u.email}</span>
                        </span>
                      </td>
                      <td className={table.td}>
                        <Badge tone={status.tone}>{status.label}</Badge>
                      </td>
                      {!readOnly && (
                        <td className={cn(table.td, "text-sm whitespace-nowrap")}>{formatAccess(u.lastAccessAt)}</td>
                      )}
                      <td className={cn(table.td, "text-sm whitespace-nowrap")}>
                        {u.expiresOn ? (
                          formatDate(u.expiresOn)
                        ) : (
                          <span className="text-muted-foreground">{t("settings.users.usersTable.message2")}</span>
                        )}
                      </td>
                      <td className={table.td}>{roleLabel(u.role)}</td>
                      {!readOnly && (
                        <td className={cn(table.td, "whitespace-nowrap")}>
                          <span className="flex justify-end gap-0.5">
                            <IconAction
                              action={{
                                label: t("settings.users.actions.editUser"),
                                icon: Pencil,
                                run: () => onEdit(u),
                              }}
                            />
                            {menu(u, "")}
                          </span>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <ul className="m-0 flex list-none flex-col gap-2 p-0 lg:hidden">
            {users.map((u) => {
              const status = accessStatus(u);
              return (
                <li key={u.id} className="flex items-start gap-3 surface p-4">
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold">{u.name}</span>
                      <Badge tone={status.tone}>{status.label}</Badge>
                    </div>
                    <span className="truncate text-sm text-muted-foreground">{u.email}</span>
                    <span className="text-sm">
                      {roleLabel(u.role)}
                      <span className="text-muted-foreground">
                        {" · "}
                        {u.expiresOn
                          ? t("settings.users.usersTable.message3", { date: formatDate(u.expiresOn) })
                          : t("settings.users.usersTable.message2")}
                      </span>
                    </span>
                    {!readOnly && (
                      <span className="text-xs text-muted-foreground">
                        {t("settings.users.usersTable.access", { access: formatAccess(u.lastAccessAt) })}
                      </span>
                    )}
                  </div>
                  {!readOnly && menu(u, "size-9")}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

/**
 * Signed in, the organization's real members, without managing them: inviting
 * and changing access come with roles enforced by the API. The demo keeps the
 * sample users and everything you can do with them.
 */
export function UsersPage() {
  return sessionState() === "connected" ? <MembersPage /> : <DemoUsersPage />;
}

function MembersPage() {
  const { t } = useTranslation();
  const [members, setMembers] = useState<CompanyUser[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    currentBackend()
      .members?.()
      .then((rows) => setMembers(rows.map(toCompanyUser)))
      .catch(() => setError(true));
  }, []);

  return (
    <Page>
      <SettingsHeader
        title={t("settings.users.membersPage.users")}
        description={t("settings.users.membersPage.access")}
      />
      {error && (
        <p role="alert" className="m-0 rounded-xl bg-destructive-soft px-3.5 py-3 text-sm text-destructive">
          {t("settings.users.membersPage.users2")}
        </p>
      )}
      {members && (
        <UsersTable
          index={0}
          readOnly
          title={t("settings.users.membersPage.usersAccessBusiness")}
          users={members}
          actions={() => []}
          onEdit={() => {}}
          empty={{ message: t("settings.users.membersPage.users3"), hint: t("settings.users.membersPage.hintEmpty") }}
        />
      )}
    </Page>
  );
}

function DemoUsersPage() {
  const { t } = useTranslation();
  const users = useUsers();
  const [editing, setEditing] = useState<{ user: CompanyUser | null; kind: UserKind } | null>(null);
  const [removing, setRemoving] = useState<CompanyUser | null>(null);
  const [resent, setResent] = useState<string | null>(null);

  const actions = (u: CompanyUser): Action[][] => [
    [
      { label: t("settings.users.actions.editUser"), icon: Pencil, run: () => setEditing({ user: u, kind: u.kind }) },
      {
        label: t("settings.users.actions.label"),
        icon: Send,
        run: u.invited && u.enabled ? () => setResent(u.email) : undefined,
      },
      {
        label: u.enabled ? t("settings.users.actions.access") : t("settings.users.actions.access2"),
        icon: Power,
        run: u.owner ? undefined : () => usersStore.updateUser(u.id, { enabled: !u.enabled }),
      },
    ],
    [
      {
        label: t("settings.users.actions.removeAccess"),
        icon: Trash2,
        danger: true,
        run: u.owner ? undefined : () => setRemoving(u),
      },
    ],
  ];

  const members = users.filter((u) => u.kind === "member");
  const advisors = users.filter((u) => u.kind === "advisor");

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <SettingsHeader
          title={t("settings.users.demoUsersPage.users")}
          description={t("settings.users.demoUsersPage.access")}
        >
          <Button onClick={() => setEditing({ user: null, kind: "member" })} className="max-lg:size-10 max-lg:px-0">
            <Plus aria-hidden="true" />
            <span className="max-lg:sr-only">{t("settings.users.demoUsersPage.newUser")}</span>
          </Button>
        </SettingsHeader>

        {resent && (
          <p role="status" className="m-0 flex gap-2 rounded-xl bg-success-soft px-3.5 py-3 text-sm">
            <MailCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
            {t("settings.users.demoUsersPage.description", { resent })}
          </p>
        )}

        <UsersTable
          index={0}
          title={t("settings.users.demoUsersPage.usersAccessBusiness")}
          users={members}
          actions={actions}
          onEdit={(u) => setEditing({ user: u, kind: u.kind })}
          empty={{
            message: t("settings.users.demoUsersPage.users2"),
            hint: t("settings.users.demoUsersPage.hintEmpty"),
          }}
        />

        <UsersTable
          index={1}
          title={t("settings.users.demoUsersPage.accessBusiness")}
          description={t("settings.users.demoUsersPage.user")}
          users={advisors}
          actions={actions}
          onEdit={(u) => setEditing({ user: u, kind: u.kind })}
          empty={{
            message: t("settings.users.demoUsersPage.access2"),
            hint: t("settings.users.demoUsersPage.hintEmpty2"),
            action: (
              <Button variant="secondary" onClick={() => setEditing({ user: null, kind: "advisor" })}>
                <UserRound aria-hidden="true" />
                {t("settings.users.demoUsersPage.actionEmpty")}
              </Button>
            ),
          }}
        />

        {editing && (
          <UserDialog
            key={editing.user?.id ?? `new-${editing.kind}`}
            open
            onOpenChange={(open) => !open && setEditing(null)}
            user={editing.user}
            kind={editing.kind}
          />
        )}
        <ConfirmDialog
          open={removing !== null}
          onOpenChange={(open) => !open && setRemoving(null)}
          title={t("settings.users.demoUsersPage.removeAccess")}
          confirmLabel={t("settings.users.demoUsersPage.removeAccess")}
          danger
          onConfirm={() => removing && usersStore.removeUser(removing.id)}
        >
          <p className="m-0">
            {t("settings.users.demoUsersPage.business", { name: removing?.name, email: removing?.email })}
          </p>
        </ConfirmDialog>
      </Page>
    </TooltipProvider>
  );
}
