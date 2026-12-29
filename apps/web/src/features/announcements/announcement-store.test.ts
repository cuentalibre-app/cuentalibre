import { DEFAULT_USER_ANNOUNCEMENT, type TourStatus, type UserAnnouncement } from "@cuentalibre/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { localBackend, setBackend } from "@/data/backend";
import { userStore } from "@/features/settings/user-store";
import {
  closeAnnouncement,
  dismissAnnouncement,
  isAnnouncementOpen,
  openAnnouncement,
  showNewAnnouncement,
} from "./announcement-store";
import { ANNOUNCEMENT } from "./announcements";

const { version } = ANNOUNCEMENT;
const send = vi.fn(async () => {});

async function account(tour: TourStatus, announcement: UserAnnouncement = DEFAULT_USER_ANNOUNCEMENT) {
  await userStore.setTourStatus(tour);
  await userStore.setAnnouncement(announcement);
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
    await account("finished", { version: "1.0.0", status: "dismissed" });
    showNewAnnouncement("connected");
    expect(isAnnouncementOpen()).toBe(true);
    closeAnnouncement();
    showNewAnnouncement("connected");
    expect(isAnnouncementOpen()).toBe(false);
  });

  it("never shows in the demo", async () => {
    await account("finished");
    showNewAnnouncement("demo");
    expect(isAnnouncementOpen()).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });

  it("isn't news to someone who has just signed up", async () => {
    await account("pending");
    showNewAnnouncement("connected");
    expect(isAnnouncementOpen()).toBe(false);
    expect(userStore.get().announcement).toEqual({ version, status: "dismissed" });
  });

  it("is kept with the account when closed, read again and dismissed", async () => {
    await account("skipped");
    showNewAnnouncement("connected");
    closeAnnouncement();
    openAnnouncement();
    closeAnnouncement();
    dismissAnnouncement();
    const section = "userAnnouncement";
    expect(send.mock.calls).toEqual([
      [[{ type: "saveSettings", section, data: { version, status: "closed" } }]],
      [[{ type: "saveSettings", section, data: { version, status: "dismissed" } }]],
    ]);
  });
});
