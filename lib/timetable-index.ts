import { cache } from "react";
import { unstable_cache } from "next/cache";
import * as Sentry from "@sentry/nextjs";
import {
  buildClassCatalog,
  fetchBocconiEvents,
  SUBSCRIPTION_REVALIDATE_SECONDS,
  type ClassOption,
} from "./bocconi-calendar";
import { TIMETABLE_WINDOW_DAYS } from "./constants";

const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;
const WEEK_ANCHOR_MS = Date.UTC(2024, 0, 1);
// A whole-campus week is a heavy upstream query: 4–9s even when Bocconi is
// idle, so the default timeout drops weeks when the thirteen run together.
const SHARD_TIMEOUT_MS = 25_000;

type ShardRange = { startDate: Date; endDate: Date };

// A dropped week hides its classes and professors until the next refresh,
// hours later, so a failed week is fetched once more.
const fetchShard = async (range: ShardRange) => {
  try {
    return await fetchBocconiEvents({ ...range, timeoutMs: SHARD_TIMEOUT_MS });
  } catch {
    return fetchBocconiEvents({ ...range, timeoutMs: SHARD_TIMEOUT_MS });
  }
};

export interface TimetableIndex {
  professors: string[];
  classes: ClassOption[];
}

// The professor and class search pages read the same weekly tables, so one
// scrape feeds both. Cache the parsed index: this is the only cache, since
// Next never caches fetches made inside unstable_cache. Without it every page
// validation would refetch and reparse thirteen weekly tables.
const getCachedTimetableIndex = unstable_cache(
  async (start: number): Promise<TimetableIndex> => {
    const end = start + TIMETABLE_WINDOW_DAYS * DAY_MS;
    const ranges: ShardRange[] = [];
    for (let cursor = start; cursor < end; cursor += WEEK_MS) {
      ranges.push({
        startDate: new Date(cursor),
        endDate: new Date(Math.min(cursor + 6 * DAY_MS, end)),
      });
    }

    const settled = await Promise.allSettled(ranges.map(fetchShard));
    const failures = settled.filter((result) => result.status === "rejected").length;
    // Throw on total failure so ISR retains the last good index and pages.
    if (failures === settled.length) {
      throw new Error(`${failures}/${settled.length} timetable index shards failed`);
    }
    if (failures > 0) {
      Sentry.captureMessage(
        `Timetable index: ${failures}/${settled.length} shards failed`,
        "warning"
      );
    }

    const events = settled.flatMap((result) =>
      result.status === "fulfilled" ? result.value : []
    );
    const names = new Set<string>();
    for (const event of events) {
      for (const teacher of event.teachers) names.add(teacher);
    }
    return {
      professors: Array.from(names).sort((a, b) => a.localeCompare(b, "it")),
      classes: buildClassCatalog(events),
    };
  },
  ["timetable-index-v1"],
  { revalidate: SUBSCRIPTION_REVALIDATE_SECONDS }
);

// Share the lookup between metadata and page validation in one render. The
// week is also part of the persistent cache key, keeping the window current.
const fetchTimetableIndex = cache(() => {
  const start =
    WEEK_ANCHOR_MS + Math.floor((Date.now() - WEEK_ANCHOR_MS) / WEEK_MS) * WEEK_MS;
  return getCachedTimetableIndex(start);
});

export const fetchProfessorNames = async (): Promise<string[]> =>
  (await fetchTimetableIndex()).professors;

export const fetchClassCatalog = async (): Promise<ClassOption[]> =>
  (await fetchTimetableIndex()).classes;
