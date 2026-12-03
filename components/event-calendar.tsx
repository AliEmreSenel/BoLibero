"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { addMonths, format, subMonths } from "date-fns";
import { ArrowRight, Loader2 } from "lucide-react";
import type { ClientEvent } from "@/lib/event-matching";
import type { useCalendarNavigation } from "@/lib/use-calendar-navigation";
import { MonthPicker } from "@/components/month-picker";
import { TimedRow, roomHref, roomLabel } from "@/components/class-item";
import { fill, formatDateFull, type Language, type Translations } from "@/lib/i18n";
import { isLinkableRoomName, resolveRoom } from "@/lib/constants";
import { ScheduleFetcher } from "@/lib/schedule-fetcher";
import { buildWindows, formatMinutes, roomStatusAt, type RoomStatus } from "@/lib/availability";
import { normalizeTime, romeDateKey, romeMinutes, toMinutes } from "@/lib/time";
import { cn } from "@/lib/utils";

const fetcher = ScheduleFetcher.getInstance();

export const eventStartMinutes = (event: ClientEvent) => {
  const time = normalizeTime(event.start);
  return time ? toMinutes(time) : 0;
};

interface EventCalendarProps {
  events: ClientEvent[];
  loading: boolean;
  failed: boolean;
  navigation: ReturnType<typeof useCalendarNavigation>;
  // Bumped once a minute by the page, so "now" stays current.
  nowTick: number;
  language: Language;
  t: Translations;
  emptyText: string;
  renderDetails: (event: ClientEvent) => ReactNode;
}

/**
 * Month picker plus the selected day's classes, each with its rooms. On
 * today's classes, a room that is free until the class starts is marked.
 * Shared by the professor and class pages.
 */
export function EventCalendar({
  events,
  loading,
  failed,
  navigation,
  nowTick,
  language,
  t,
  emptyText,
  renderDetails,
}: EventCalendarProps) {
  const { selectedDate, currentMonth, selectDate, moveMonth } = navigation;
  // Live status of rooms, keyed "building/room", for today's classes.
  const [roomStatuses, setRoomStatuses] = useState<Record<string, RoomStatus>>({});

  const todayKey = romeDateKey();
  const now = useMemo(() => {
    void nowTick;
    return romeMinutes();
  }, [nowTick]);
  const selectedKey = format(selectedDate, "yyyy-MM-dd");
  const isTodaySelected = selectedKey === todayKey;

  const dayEvents = useMemo(
    () =>
      events
        .filter((event) => event.date === selectedKey)
        .sort((a, b) => eventStartMinutes(a) - eventStartMinutes(b)),
    [events, selectedKey],
  );

  // Today's classes show whether their room is free right now.
  useEffect(() => {
    if (!isTodaySelected || dayEvents.length === 0) return;
    let cancelled = false;
    const today = new Date();
    fetcher
      .fetchScheduleForDate(today)
      .then(() => {
        if (cancelled) return;
        const minute = romeMinutes();
        const statuses: Record<string, RoomStatus> = {};
        for (const event of dayEvents) {
          for (const { roomName } of event.rooms) {
            const canonical = resolveRoom(roomName);
            if (!canonical) continue;
            const windows = buildWindows(
              fetcher.getFreeTimeSlots(canonical.building, canonical.room, today),
              fetcher.getStudyRoomTimeSlots(canonical.building, canonical.room, today),
            );
            statuses[`${canonical.building}/${canonical.room}`] = roomStatusAt(windows, minute);
          }
        }
        setRoomStatuses(statuses);
      })
      .catch(() => {
        // Live room status is a bonus; the schedule itself still renders.
      });
    return () => {
      cancelled = true;
    };
  }, [isTodaySelected, dayEvents, nowTick]);

  const daysWithEvents = useMemo(() => new Set(events.map((event) => event.date)), [events]);

  return (
    <div className="grid items-start gap-3 sm:gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      <div className="-mx-3 min-w-0 sm:mx-0">
        <MonthPicker
          month={currentMonth}
          selected={selectedDate}
          today={new Date()}
          daysWithEvents={daysWithEvents}
          onSelect={selectDate}
          onPrev={() => moveMonth(subMonths(currentMonth, 1))}
          onNext={() => moveMonth(addMonths(currentMonth, 1))}
          onToday={() => selectDate(new Date())}
          loading={loading}
          language={language}
          t={t}
          footer={t.dotHint}
        />
      </div>

      <section
        aria-label={formatDateFull(selectedDate, language)}
        className="min-w-0 sm:rounded-2xl sm:border sm:bg-card sm:p-4 sm:px-[18px]"
      >
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 className="text-sm font-bold capitalize sm:text-lg">
            {formatDateFull(selectedDate, language)}
          </h2>
          {!loading && dayEvents.length > 0 && (
            <span className="text-xs text-muted-foreground sm:text-sm">
              {dayEvents.length} {dayEvents.length === 1 ? t.classSingular : t.classPlural}
            </span>
          )}
        </div>
        {loading ? (
          <div
            role="status"
            className="flex items-center justify-center gap-2 py-10 text-muted-foreground"
          >
            <Loader2 className="h-5 w-5 animate-spin" />
            {t.loadingEvents}
          </div>
        ) : failed ? (
          <p role="alert" className="rounded-xl bg-destructive/10 p-4 text-destructive">
            {t.error}
          </p>
        ) : dayEvents.length === 0 ? (
          <p className="rounded-xl bg-muted p-6 text-center text-muted-foreground">{emptyText}</p>
        ) : (
          <ol className="flex flex-col gap-2">
            {dayEvents.map((event, index) => (
              <li key={`${event.start}-${event.code}-${index}`}>
                <TimedRow
                  start={event.start}
                  end={event.end}
                  footer={event.rooms.map((room, roomIndex) => {
                    const canonical = resolveRoom(room.roomName);
                    const status = canonical
                      ? roomStatuses[`${canonical.building}/${canonical.room}`]
                      : undefined;
                    const freeNow =
                      isTodaySelected &&
                      status?.state === "free" &&
                      status.current &&
                      eventStartMinutes(event) > now;
                    const content = (
                      <>
                        <span>
                          <strong>{roomLabel(room)}</strong>
                          {freeNow
                            ? ` · ${fill(t.roomFreeNowUntil, { time: formatMinutes(status.until) })}`
                            : ""}
                        </span>
                        {isLinkableRoomName(room.roomName) && (
                          <ArrowRight className="h-4 w-4 shrink-0" aria-label={t.openRoom} role="img" />
                        )}
                      </>
                    );
                    const className = cn(
                      "flex min-h-11 items-center justify-between gap-2 px-2.5 py-2 text-xs sm:px-3.5 sm:text-[13px]",
                      freeNow ? "bg-free text-free-foreground" : "bg-busy text-foreground",
                    );
                    return isLinkableRoomName(room.roomName) ? (
                      <Link
                        key={roomIndex}
                        href={roomHref(room.building, room.roomName)}
                        className={className}
                      >
                        {content}
                      </Link>
                    ) : (
                      <div key={roomIndex} className={className}>
                        {content}
                      </div>
                    );
                  })}
                >
                  {renderDetails(event)}
                </TimedRow>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
