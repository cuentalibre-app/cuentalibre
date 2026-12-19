import { expect, it } from "vitest";
import { issuanceMode, verifactuExit, exitHeader } from "./verifactu";

it("allows a trial exit until the day before mandatory adaptation", () => {
  expect(verifactuExit("2028-10-05")).toBeNull();
  expect(issuanceMode("2028-10-05", false, false, null, false)).toBe("legacy");
  expect(issuanceMode("2028-10-06", false, false, null, false)).toBe("blocked");
});
it("requires a real notification and keeps the full final day, except for SII", () => {
  const end = verifactuExit("2028-10-06");
  expect(exitHeader("2028-10-06", end)).toBe("31-12-2028");
  expect(exitHeader("2029-01-01", end)).toBeUndefined();
  expect(issuanceMode("2028-12-31", true, false, end, true)).toBe("adapted");
  expect(issuanceMode("2029-01-01", true, false, end, true)).toBe("blocked");
  expect(issuanceMode("2029-01-01", true, false, end, false)).toBe("adapted");
  expect(issuanceMode("2028-10-06", true, true, null, false)).toBe("outside");
});
