"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ClientEvent } from "@/lib/event-matching";
import { calendarRange } from "@/lib/calendar-navigation";
import { isFreeTimeEvent } from "@/lib/constants";

/**
 * Classes of one professor or class (`{ prof }` or `{ class }`) for the weeks
 * shown around a month. A late response for a month the user already left is
 * dropped.
 */
export function useMonthEvents(filter: Record<string, string>, month: Date) {
  const [events, setEvents] = useState<ClientEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const latestRequest = useRef(0);
  const filterKey = new URLSearchParams(filter).toString();
  const monthTime = month.getTime();

  const reload = useCallback(async () => {
    const request = ++latestRequest.current;
    setLoading(true);
    setFailed(false);
    try {
      const { from, to } = calendarRange(new Date(monthTime));
      const query = new URLSearchParams(filterKey);
      query.set("from", from);
      query.set("to", to);
      const response = await fetch(`/api/events?${query.toString()}`);
      if (!response.ok) {
        throw new Error(`events API returned ${response.status}`);
      }
      const data = (await response.json()) as { events: ClientEvent[] };
      if (request !== latestRequest.current) return;
      setEvents(data.events.filter((event) => !isFreeTimeEvent(event)));
    } catch (err) {
      if (request !== latestRequest.current) return;
      console.error("Error loading schedule:", err);
      setFailed(true);
      setEvents([]);
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, [filterKey, monthTime]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { events, loading, failed, reload };
}
