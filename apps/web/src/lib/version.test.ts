import { describe, expect, it } from "vitest";
import { isNewerVersion, parseVersion } from "./version";

describe("parseVersion", () => {
  it("reads a release, with or without the tag's v", () => {
    expect(parseVersion("1.3.9")).toEqual([1, 3, 9]);
    expect(parseVersion("v1.3.9")).toEqual([1, 3, 9]);
  });

  it("reads the release a build past a tag starts from", () => {
    expect(parseVersion("1.3.9-2-gabc1234")).toEqual([1, 3, 9]);
  });

  it("rejects what isn't a version, such as a commit hash", () => {
    expect(parseVersion("bfc8da9")).toBeNull();
    expect(parseVersion("")).toBeNull();
  });
});

describe("isNewerVersion", () => {
  it("compares each part as a number", () => {
    expect(isNewerVersion("1.3.10", "1.3.9")).toBe(true);
    expect(isNewerVersion("1.10.0", "1.9.9")).toBe(true);
    expect(isNewerVersion("2.0.0", "1.99.99")).toBe(true);
  });

  it("is false for the same or an older release", () => {
    expect(isNewerVersion("1.3.9", "1.3.9")).toBe(false);
    expect(isNewerVersion("1.3.8", "1.3.9")).toBe(false);
  });

  it("treats a build past a tag as that release", () => {
    expect(isNewerVersion("1.3.9", "1.3.9-2-gabc1234")).toBe(false);
    expect(isNewerVersion("1.4.0", "1.3.9-2-gabc1234")).toBe(true);
  });

  it("is false when either side isn't a version", () => {
    expect(isNewerVersion("1.4.0", "bfc8da9")).toBe(false);
    expect(isNewerVersion("", "1.3.9")).toBe(false);
  });
});
