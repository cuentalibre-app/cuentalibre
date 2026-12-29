import { DEFAULT_USER_ANNOUNCEMENTS, type TourStatus, type UserAnnouncements } from "@cuentalibre/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { localBackend, setBackend } from "@/data/backend";
import { userStore } from "@/features/settings/user-store";
import {
  closeAnnouncement,
  dismissAnnouncements,
  isAnnouncementOpen,
  openAnnouncement,
  showNewAnnouncement,
  withLatestSeen,
} from "./announcement-store";
import { ANNOUNCEMENTS } from "./announcements";

const { version } = ANNOUNCEMENTS[0];
const versions = ANNOUNCEMENTS.map((a) => a.version);
const send = vi.fn(async () => {});

async function account(tour: TourStatus, announcements: UserAnnouncements = DEFAULT_USER_ANNOUNCEMENTS) {
  await userStore.setTourStatus(tour);
  await userStore.setAnnouncements(announcements);
  send.mockClear();
}

beforeEach(() => {
  vi.stubGlobal("window", { location: { search: "" } });
  setBackend({ ...localBackend, send });
});
afterEach(() => {
  closeAnnouncement();
  setBackend(localBackend);
  vi.unstubAllGlobals();
});

describe("the version announcement", () => {
  it("pops up once for each announced version", async () => {
    await account("finished", { seen: "1.0.0", waiting: [] });
    showNewAnnouncement("connected");
    expect(isAnnouncementOpen()).toBe(true);
    closeAnnouncement();
    showNewAnnouncement("connected");
    expect(isAnnouncementOpen()).toBe(false);
  });

  it("leaves alone someone who has seen a later one, after a rollback", async () => {
    await account("finished", { seen: "999.0.0", waiting: [] });
    showNewAnnouncement("connected");
    expect(isAnnouncementOpen()).toBe(false);
    openAnnouncement(version);
    closeAnnouncement();
    expect(send).not.toHaveBeenCalled();
  });

  it("never shows in the demo", async () => {
    await account("finished");
    showNewAnnouncement("demo");
    expect(isAnnouncementOpen()).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });

  it("only waits among the notices of someone who has just signed up", async () => {
    await account("pending");
    showNewAnnouncement("connected");
    expect(isAnnouncementOpen()).toBe(false);
    expect(userStore.get().announcements).toEqual({ seen: version, waiting: [version] });
  });

  it("is kept with the account when closed, read again and dismissed", async () => {
    await account("skipped");
    showNewAnnouncement("connected");
    closeAnnouncement();
    openAnnouncement(version);
    closeAnnouncement();
    dismissAnnouncements(versions);
    const section = "userAnnouncements";
    expect(send.mock.calls).toEqual([
      [[{ type: "saveSettings", section, data: { seen: version, waiting: versions } }]],
      [[{ type: "saveSettings", section, data: { seen: version, waiting: [] } }]],
    ]);
  });
});

describe("the announcements that pile up", () => {
  const published = ["1.9.0", "1.8.0", "1.7.0"];

  it("keeps those skipped, but not one already removed", () => {
    expect(withLatestSeen({ seen: "1.7.0", waiting: [] }, published)).toEqual({
      seen: "1.9.0",
      waiting: ["1.9.0", "1.8.0"],
    });
  });

  it("keeps those that were waiting, latest first", () => {
    expect(withLatestSeen({ seen: "1.8.0", waiting: ["1.7.0"] }, published).waiting).toEqual(["1.9.0", "1.7.0"]);
  });

  it("drops those the app no longer has", () => {
    expect(withLatestSeen({ seen: "1.6.0", waiting: ["1.6.0"] }, published).waiting).toEqual(published);
  });

  it("gives a newcomer only the latest", () => {
    expect(withLatestSeen(DEFAULT_USER_ANNOUNCEMENTS, published, true).waiting).toEqual(["1.9.0"]);
  });
});

it("holds three announcements at most, latest first", () => {
  expect(versions.length).toBeLessThanOrEqual(3);
  expect(versions).toEqual([...versions].sort((a, b) => b.localeCompare(a, "en", { numeric: true })));
});
