import { afterEach, describe, expect, it } from "vitest";
import { DEMO_TODAY, startDemoClock } from "./demo-clock";

const RealDate = Date;

afterEach(() => {
  globalThis.Date = RealDate;
});

describe("startDemoClock", () => {
  it("moves today to the demo's day", () => {
    startDemoClock();
    const demoDay = new RealDate(DEMO_TODAY).getTime();
    expect(Math.abs(new Date().getTime() - demoDay)).toBeLessThan(1000);
    expect(Math.abs(Date.now() - demoDay)).toBeLessThan(1000);
    expect(new Date()).toBeInstanceOf(RealDate);
  });

  it("leaves dates built from a value as they are", () => {
    startDemoClock();
    expect(new Date("2025-03-01").toISOString()).toBe("2025-03-01T00:00:00.000Z");
    expect(new Date(2025, 2, 1).getMonth()).toBe(2);
    expect(Date.UTC(2025, 0, 1)).toBe(RealDate.UTC(2025, 0, 1));
  });
});
