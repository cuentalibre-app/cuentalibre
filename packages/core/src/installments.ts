import { cents, type Cents } from "./money";

/*
 * Payments on account of IRPF under direct estimation (form 130) from 2027: RDL 43/2026
 * (BOE-A-2026-24701) art. 2, which changes LIRPF art. 101.11 and RIRPF arts. 109 and 110.
 */

export const INSTALLMENT_REFORM_YEAR = 2027;

/** From this turnover on, the rate stays at 20 % (LIRPF art. 101.11.a). */
export const HIGH_TURNOVER = cents(25_000_000);

/**
 * How a year's installments are paid: with form 130, not at all (RIRPF art. 109.2), or charged by
 * the AEAT to the bank account given in the census declaration (RIRPF art. 110.5).
 */
export type InstallmentMethod = "filed" | "exempt" | "automatic";

export interface InstallmentSetup {
  method: InstallmentMethod;
  /** What the AEAT charges each quarter when it is automatic. */
  amount: Cents;
  /** Whether the turnover of the reference year reached the limit; absent, the books tell. */
  highTurnover?: boolean;
}

/**
 * The year whose turnover sets the rate: the last one whose income tax return was due before the
 * first installment window opens in April, so always two years before.
 */
export const installmentReferenceYear = (year: number) => year - 2;

/** Rate of form 130 on the cumulative net income: 20 %, or 19 % from 2027 below the turnover limit. */
export const installmentRate = (year: number, highTurnover: boolean) =>
  year >= INSTALLMENT_REFORM_YEAR && !highTurnover ? 0.19 : 0.2;
