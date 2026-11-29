/**
 * The day the demo lives in. Its sample data (src/mocks) has fixed dates through the end of
 * 2026, and every screen opens on the period of today: on the real date, from 2027 the demo
 * would open on an empty year and, before that, show invoices dated in the future.
 */
export const DEMO_TODAY = "2026-11-15T10:00:00+01:00";

/**
 * Moves the browser's clock to the demo's day, before the first render, so every `new Date()`
 * and `Date.now()` in the app and its libraries (date pickers, charts) agree on it. Time keeps
 * running from there. Dates built from a value are left as they are.
 */
export function startDemoClock(today = DEMO_TODAY) {
  const RealDate = Date;
  const offset = new RealDate(today).getTime() - RealDate.now();
  class DemoDate extends RealDate {
    constructor(...args: [] | ConstructorParameters<DateConstructor>) {
      super(...((args.length === 0 ? [RealDate.now() + offset] : args) as [number]));
    }
    static override now() {
      return RealDate.now() + offset;
    }
  }
  globalThis.Date = DemoDate as DateConstructor;
}
