import { describe, expect, it } from "vitest";
import { quarterStart, viesCheckApplies, viesCheckIsCurrent, viesNumber, viesVatNumber } from "./vies";

describe("viesNumber", () => {
  it("splits the prefix off, with or without it and its separators", () => {
    expect(viesNumber("FR 40 303 265 045", "Francia")).toEqual({ countryCode: "FR", number: "40303265045" });
    expect(viesNumber("40303265045", "Francia")).toEqual({ countryCode: "FR", number: "40303265045" });
    expect(viesNumber("ie6388047v", "Irlanda")).toEqual({ countryCode: "IE", number: "6388047V" });
  });

  it("uses EL for Greece", () => {
    expect(viesNumber("EL094259216", "Grecia")).toEqual({ countryCode: "EL", number: "094259216" });
  });

  it("is null for Spain, outside the EU and without a number", () => {
    expect(viesNumber("ESB12345674", "España")).toBeNull();
    expect(viesNumber("12-3456789", "Estados Unidos")).toBeNull();
    expect(viesNumber("FR", "Francia")).toBeNull();
    expect(viesNumber("", "Francia")).toBeNull();
  });
});

describe("viesCheckApplies", () => {
  const check = { vatNumber: "FR40303265045", checkedAt: "2026-11-02T10:00:00.000Z" };

  it("holds for the number checked, however it is typed", () => {
    expect(viesCheckApplies(check, { taxId: "40303265045", country: "Francia" })).toBe(true);
    expect(viesCheckApplies(check, { taxId: "FR40303265045", country: "Francia" })).toBe(true);
  });

  it("not for another number or country", () => {
    expect(viesCheckApplies(check, { taxId: "FR40303265046", country: "Francia" })).toBe(false);
    expect(viesCheckApplies(check, { taxId: "40303265045" })).toBe(false);
  });
});

describe("viesCheckIsCurrent", () => {
  const contact = { taxId: "FR40303265045", country: "Francia" };
  const check = { vatNumber: viesVatNumber({ countryCode: "FR", number: "40303265045" }), checkedAt: "" };

  it("holds from the first day of the invoice's quarter", () => {
    expect(viesCheckIsCurrent({ ...check, checkedAt: "2026-10-01T08:00:00.000Z" }, contact, "2026-12-10")).toBe(true);
    expect(viesCheckIsCurrent({ ...check, checkedAt: "2026-12-11T08:00:00.000Z" }, contact, "2026-12-10")).toBe(true);
  });

  it("not from an earlier quarter, nor without a check", () => {
    expect(viesCheckIsCurrent({ ...check, checkedAt: "2026-09-30T08:00:00.000Z" }, contact, "2026-10-01")).toBe(false);
    expect(viesCheckIsCurrent(undefined, contact, "2026-10-01")).toBe(false);
  });

  it("not once the tax ID changed", () => {
    const later = { ...check, checkedAt: "2026-11-01T08:00:00.000Z" };
    expect(viesCheckIsCurrent(later, { ...contact, taxId: "FR11111111111" }, "2026-11-02")).toBe(false);
  });
});

describe("quarterStart", () => {
  it("gives the first day of the quarter", () => {
    expect(quarterStart("2026-01-31")).toBe("2026-01-01");
    expect(quarterStart("2026-06-30")).toBe("2026-04-01");
    expect(quarterStart("2026-09-01")).toBe("2026-07-01");
    expect(quarterStart("2026-12-10")).toBe("2026-10-01");
  });
});
