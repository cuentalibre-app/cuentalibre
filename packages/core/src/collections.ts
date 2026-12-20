import { isOverdue, isSupportedDate, toIsoDate } from "./invoices";
import { lateInterest } from "./late-interest";
import { sumBy } from "./money";
import { amountOutstanding } from "./purchases";

type Invoice = Pick<Parameters<typeof lateInterest>[0], "issuedOn" | "dueOn" | "total" | "payments" | "clientType"> & {
  paid: boolean;
  supported: boolean;
};

/** Each settled invoice counts once, on its last payment. Early payments contribute zero days. */
export function collectionSummary<T extends Invoice>(invoices: T[], today: Date) {
  const history = invoices
    .flatMap((invoice) => (invoice.payments ?? []).map((payment) => ({ invoice, ...payment })))
    .sort((a, b) => b.date.localeCompare(a.date));
  const delays: number[] = [];
  const pending = invoices.flatMap((invoice) => {
    const { paid, dueOn, payments = [] } = invoice;
    if (invoice.total <= 0) return [];
    if (paid) {
      const final = payments.reduce((last, p) => (p.date > last ? p.date : last), "");
      if (
        dueOn &&
        isSupportedDate(dueOn) &&
        dueOn >= invoice.issuedOn &&
        isSupportedDate(final) &&
        final >= invoice.issuedOn &&
        final <= toIsoDate(today)
      )
        delays.push(Math.max(0, (Date.parse(final) - Date.parse(dueOn)) / 86400000));
      return [];
    }
    const balance = amountOutstanding(
      invoice.total,
      payments.map((p) => p.amount),
    );
    return balance > 0 ? [{ invoice, balance }] : [];
  });
  const overdue = pending
    .filter(({ invoice }) => isOverdue(invoice.dueOn, false, today))
    .map(({ invoice, balance }) => {
      const result = invoice.supported
        ? lateInterest({ ...invoice, today, singleDeadline: true, agreedRate: "", includeRecovery: true })
        : undefined;
      return { invoice, balance, estimate: result && !result.error ? result : undefined };
    });
  const estimates = overdue.flatMap((row) => (row.estimate ? [row.estimate] : []));
  return {
    history,
    average: delays.length ? Math.round(delays.reduce((sum, n) => sum + n, 0) / delays.length) : null,
    pending: pending.length,
    overdue,
    principal: sumBy(overdue, (row) => row.balance),
    estimatedCount: estimates.length,
    interest: sumBy(estimates, (e) => e.interest),
    recovery: sumBy(estimates, (e) => e.recovery),
  };
}
