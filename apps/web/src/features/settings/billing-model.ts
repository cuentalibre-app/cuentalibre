import { t } from "@/i18n";
import type { Billing, BillingPeriod, Plan, Subscription } from "@cuentalibre/contracts";
import { applyRate, cents, type Cents } from "@cuentalibre/core";

/** VAT added on top of the Cloud prices, which are quoted without it. */
export const CLOUD_VAT_RATE = 0.21;

/** Length of the free trial, as the landing promises it. */
export const TRIAL_DAYS = 30;

export interface PeriodOption {
  value: BillingPeriod;
  label: string;
  /** What each charge costs, VAT not included. */
  price: Cents;
  months: number;
  /** "al mes", "cada trimestre"… */
  every: string;
}

/** The Cloud prices, the same as Stripe's and the landing's. */
export const PERIODS: PeriodOption[] = [
  {
    value: "monthly",
    get label() {
      return t("billing.periods.monthlyLabel");
    },
    price: cents(499),
    months: 1,
    get every() {
      return t("billing.periods.month");
    },
  },
  {
    value: "quarterly",
    get label() {
      return t("billing.periods.quarterlyLabel");
    },
    price: cents(1347),
    months: 3,
    get every() {
      return t("billing.periods.quarter");
    },
  },
  {
    value: "yearly",
    get label() {
      return t("billing.periods.yearlyLabel");
    },
    price: cents(4788),
    months: 12,
    get every() {
      return t("billing.periods.every");
    },
  },
];

export const periodOf = (value: BillingPeriod) => PERIODS.find((period) => period.value === value)!;

/** What a period comes to per month, the figure the landing leads with. */
export const perMonth = (period: PeriodOption): Cents => cents(period.price / period.months);

/** Whole percentage saved against paying monthly; 0 for monthly itself. */
export function savingOf(period: PeriodOption): number {
  const monthly = PERIODS[0]!.price * period.months;
  return Math.round((1 - period.price / monthly) * 100);
}

/** The amount charged, VAT included. */
export const withVat = (price: Cents): Cents => applyRate(price, 1 + CLOUD_VAT_RATE);

/** Days of trial left, counting today's as a whole one; 0 once it ended. */
export function trialDaysLeft(plan: Plan, now = new Date()): number {
  const left = new Date(plan.trialEndsAt).getTime() - now.getTime();
  return Math.max(0, Math.ceil(left / (24 * 60 * 60 * 1000)));
}

/**
 * When a subscription taken now first charges: when the trial ends, as the API sets it up.
 * Null to charge at once: after the trial, or within its last two days, too short for Stripe.
 */
export function firstChargeOf(plan: Plan, now = new Date()): string | null {
  if (plan.status !== "trial") return null;
  const left = new Date(plan.trialEndsAt).getTime() - now.getTime();
  return left > (2 * 24 + 1) * 60 * 60 * 1000 ? plan.trialEndsAt : null;
}

/** "2026-11-23" from an ISO timestamp, in the user's time zone. */
export function localDate(iso: string): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** A subscription that still charges, or will again: one is enough per company. */
export const isLive = (subscription: Subscription | null) =>
  subscription !== null && !["canceled", "incomplete_expired"].includes(subscription.status);

export type PlanState = "cancelled" | "pastDue" | "active" | "trial" | "subscriptionEnded" | "trialEnded";

/** Where the company stands, as the settings hub and the plan page name it. */
export function planState({ plan, subscription }: Billing): PlanState {
  const subscribed = isLive(subscription);
  if (subscribed && subscription!.cancelAtPeriodEnd) return "cancelled";
  if (plan.status === "pastDue") return "pastDue";
  if (subscribed) return "active";
  if (plan.status === "trial") return "trial";
  return subscription ? "subscriptionEnded" : "trialEnded";
}

/** The plan's title and its badge, for a state; `short` is the badge where space is tight. */
export function planHeadline(
  billing: Billing,
  now = new Date(),
): { title: string; badge: string; short?: string; tone: PlanTone } {
  const state = planState(billing);
  const left = trialDaysLeft(billing.plan, now);
  switch (state) {
    case "cancelled":
      return { title: t("billing.planHeadline.title"), badge: t("billing.planHeadline.badge"), tone: "danger" };
    case "pastDue":
      return {
        title: t("billing.planHeadline.title"),
        badge: t("billing.planHeadline.paymentPending"),
        tone: "warning",
      };
    case "active":
      return { title: t("billing.planHeadline.title"), badge: t("billing.planHeadline.badge2"), tone: "success" };
    case "trial":
      return {
        title: t("billing.planHeadline.title2"),
        badge: left === 1 ? t("billing.planHeadline.badge3") : t("billing.planHeadline.badge4", { left }),
        short: left === 1 ? t("billing.planHeadline.short") : t("billing.planHeadline.short2", { left }),
        tone: "primary",
      };
    case "subscriptionEnded":
      return {
        title: t("billing.planHeadline.subscription"),
        badge: t("billing.planHeadline.reading"),
        tone: "warning",
      };
    case "trialEnded":
      return { title: t("billing.planHeadline.title3"), badge: t("billing.planHeadline.reading"), tone: "warning" };
  }
}

type PlanTone = "danger" | "warning" | "success" | "primary";
