import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BocconiEvent } from "@/lib/bocconi-calendar";

const { fetchBocconiEvents, captureMessage } = vi.hoisted(() => ({
  fetchBocconiEvents: vi.fn(),
  captureMessage: vi.fn(),
}));

// Exercise the loader without a Next.js incremental-cache server in unit tests.
vi.mock("next/cache", () => ({ unstable_cache: (loader: unknown) => loader }));
vi.mock("@/lib/bocconi-calendar", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/bocconi-calendar")>()),
  fetchBocconiEvents,
}));
vi.mock("@sentry/nextjs", () => ({ captureMessage }));

import { fetchClassCatalog, fetchProfessorNames } from "@/lib/timetable-index";

const event = (overrides: Partial<BocconiEvent>): BocconiEvent => ({
  date: "2026-10-28",
  start: "08:30",
  end: "10:00",
  type: "Lezione",
  code: "",
  className: "",
  description: "",
  teachers: [],
  rooms: [],
  teacherRaw: "",
  roomRaw: "",
  ...overrides,
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-10-28T09:00:00Z"));
  fetchBocconiEvents.mockReset();
  captureMessage.mockClear();
});

afterEach(() => vi.useRealTimers());

describe("timetable index loader", () => {
  it("deduplicates and sorts names from thirteen aligned weekly shards", async () => {
    fetchBocconiEvents.mockResolvedValue([
      event({ teachers: ["Rossi A.", "Bianchi B.", "Rossi A."] }),
    ]);

    expect(await fetchProfessorNames()).toEqual(["Bianchi B.", "Rossi A."]);
    expect(fetchBocconiEvents).toHaveBeenCalledTimes(13);
    expect(fetchBocconiEvents).toHaveBeenNthCalledWith(1, {
      startDate: new Date("2026-10-26T00:00:00Z"),
      endDate: new Date("2026-11-01T00:00:00Z"),
      timeoutMs: 25_000,
    });
    expect(fetchBocconiEvents).toHaveBeenNthCalledWith(13, {
      startDate: new Date("2027-01-18T00:00:00Z"),
      endDate: new Date("2027-01-24T00:00:00Z"),
      timeoutMs: 25_000,
    });
  });

  it("builds the class catalog from the same shards, without section-less exams", async () => {
    fetchBocconiEvents.mockResolvedValue([
      event({
        code: "20127",
        className: "Cl.12",
        description: "CORPORATE FINANCE\nBIEF",
        teachers: ["Rossi A."],
      }),
      event({ code: "20127", className: "Cl.3", description: "CORPORATE FINANCE" }),
      event({ code: "20127", type: "Esame (S)", description: "CORPORATE FINANCE" }),
    ]);

    const classes = await fetchClassCatalog();

    expect(classes.map((item) => item.id)).toEqual(["20127::Cl.3", "20127::Cl.12"]);
    expect(classes[1]).toMatchObject({
      code: "20127",
      section: "Cl.12",
      title: "CORPORATE FINANCE",
      teachers: ["Rossi A."],
      meetings: [{ day: 3, start: "08:30" }],
    });
  });

  it("rejects total upstream failure so an empty index cannot replace the cache", async () => {
    fetchBocconiEvents.mockRejectedValue(new Error("upstream unavailable"));

    await expect(fetchProfessorNames()).rejects.toThrow("13/13 timetable index shards failed");
    await expect(fetchClassCatalog()).rejects.toThrow("13/13 timetable index shards failed");
  });

  it("fetches a failed week once more before giving up on it", async () => {
    let failedOnce = false;
    fetchBocconiEvents.mockImplementation(async ({ startDate }: { startDate: Date }) => {
      if (startDate.toISOString().startsWith("2026-11-02") && !failedOnce) {
        failedOnce = true;
        throw new Error("upstream timeout");
      }
      return [event({ code: "30062", className: "Cl.43", teachers: ["Rossi A."] })];
    });

    expect(await fetchClassCatalog()).toHaveLength(1);
    expect(fetchBocconiEvents).toHaveBeenCalledTimes(14);
    expect(captureMessage).not.toHaveBeenCalled();
  });

  it("keeps surviving entries and reports a week that failed twice", async () => {
    fetchBocconiEvents.mockImplementation(async ({ startDate }: { startDate: Date }) => {
      if (startDate.toISOString().startsWith("2026-11-02")) throw new Error("upstream down");
      return [event({ code: "30062", className: "Cl.43", teachers: ["Rossi A."] })];
    });

    expect(await fetchProfessorNames()).toEqual(["Rossi A."]);
    expect(fetchBocconiEvents).toHaveBeenCalledTimes(14);
    expect(captureMessage).toHaveBeenCalledWith(
      "Timetable index: 1/13 shards failed",
      "warning"
    );
  });
});
