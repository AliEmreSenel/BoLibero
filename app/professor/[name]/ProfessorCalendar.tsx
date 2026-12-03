"use client";

import { useState, useEffect, useMemo } from "react";
import { format, parseISO } from "date-fns";
import { it, enUS } from "date-fns/locale";
import { useParams, useSearchParams } from "next/navigation";
import { Check, Link2, RefreshCw } from "lucide-react";
import { PageLayout } from "@/components/page-layout";
import { DetailHeader, headerActionClass } from "@/components/detail-header";
import { EventCalendar, eventStartMinutes as startMinutes } from "@/components/event-calendar";
import { useCalendarNavigation } from "@/lib/use-calendar-navigation";
import { useMonthEvents } from "@/lib/use-month-events";
import { ClassDetails, eventCourseTitle, roomHref, roomLabel } from "@/components/class-item";
import { fill, useTranslation } from "@/lib/i18n";
import { useLanguage } from "@/lib/settings";
import { isLinkableRoomName } from "@/lib/constants";
import { formatDuration, formatMinutes } from "@/lib/availability";
import { normalizeTime, romeDateKey, romeMinutes } from "@/lib/time";
import { cn, decodeRouteParam } from "@/lib/utils";
import { professorInitials, professorsHref } from "@/lib/professor-search";

export default function ProfessorCalendar() {
  const params = useParams();
  const searchParams = useSearchParams();
  const rawName = Array.isArray(params.name) ? params.name[0] : (params.name as string);
  const name = decodeRouteParam(rawName);

  const navigation = useCalendarNavigation();
  const { currentMonth } = navigation;
  const {
    events: profEvents,
    loading,
    failed,
    reload,
  } = useMonthEvents({ prof: name }, currentMonth);
  const [copied, setCopied] = useState(false);
  const [nowTick, setNowTick] = useState(0);
  const [language, setLanguage] = useLanguage();

  const t = useTranslation(language);
  const locale = language === "it" ? it : enUS;

  useEffect(() => {
    const id = setInterval(() => setNowTick((tick) => tick + 1), 60_000);
    return () => clearInterval(id);
  }, []);

  const todayKey = romeDateKey();
  const now = useMemo(() => {
    void nowTick;
    return romeMinutes();
  }, [nowTick]);

  const subjects = useMemo(() => {
    const names = [...new Set(profEvents.map((event) => eventCourseTitle(event)).filter(Boolean))];
    return names.length > 2 ? `${names.slice(0, 2).join(", ")}…` : names.join(", ");
  }, [profEvents]);

  const nextClass = useMemo(() => {
    const nowTime = formatMinutes(now);
    return [...profEvents]
      .filter(
        (event) =>
          event.date > todayKey ||
          (event.date === todayKey && (normalizeTime(event.start) ?? "") > nowTime),
      )
      .sort((a, b) => a.date.localeCompare(b.date) || startMinutes(a) - startMinutes(b))[0];
  }, [profEvents, todayKey, now]);

  const band = useMemo(() => {
    if (!nextClass) return null;
    const isToday = nextClass.date === todayKey;
    const dayLabel = isToday ? t.today : format(parseISO(nextClass.date), "EEE d MMM", { locale });
    const room = nextClass.rooms.find((candidate) => isLinkableRoomName(candidate.roomName));
    const parts = [room ? roomLabel(room) : nextClass.room_raw];
    if (isToday)
      parts.push(fill(t.inDuration, { d: formatDuration(startMinutes(nextClass) - now) }));
    return {
      tone: "ink" as const,
      href: room ? roomHref(room.building, room.roomName) : undefined,
      content: (
        <span>
          <strong>
            {t.nextClassLabel}: {eventCourseTitle(nextClass)}, {dayLabel}{" "}
            {normalizeTime(nextClass.start) ?? nextClass.start}
          </strong>{" "}
          · {parts.filter(Boolean).join(" · ")}
        </span>
      ),
    };
  }, [nextClass, todayKey, now, t, locale]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard blocked: keep the label unchanged.
    }
  };

  return (
    <PageLayout language={language} onLanguageChange={setLanguage}>
      <div className="mx-auto w-full max-w-[1240px] px-3 pb-5 sm:px-6 sm:pt-5">
        <DetailHeader
          mobileTitle={t.professorDetailTitle}
          backHref={professorsHref(searchParams.get("q") ?? "")}
          backLabel={t.allProfessors}
          title={name}
          avatar={professorInitials(name)}
          subtitle={
            loading
              ? undefined
              : [
                  subjects,
                  fill(t.classesThisMonth, {
                    n: profEvents.filter((event) =>
                      event.date.startsWith(format(currentMonth, "yyyy-MM")),
                    ).length,
                  }),
                ]
                  .filter(Boolean)
                  .join(" · ")
          }
          band={band}
          actions={
            <>
              <button
                type="button"
                aria-label={copied ? t.linkCopied : t.copyLink}
                title={copied ? t.linkCopied : t.copyLink}
                onClick={copyLink}
                className={headerActionClass}
              >
                {copied ? (
                  <Check className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Link2 className="h-4 w-4" aria-hidden="true" />
                )}
                <span className="sr-only sm:not-sr-only">{copied ? t.linkCopied : t.copyLink}</span>
              </button>
              <button
                type="button"
                onClick={() => void reload()}
                disabled={loading}
                aria-label={t.refresh}
                className={headerActionClass}
              >
                <RefreshCw
                  className={cn("h-4 w-4", loading && "animate-spin")}
                  aria-hidden="true"
                />
              </button>
            </>
          }
        />

        <EventCalendar
          events={profEvents}
          loading={loading}
          failed={failed}
          navigation={navigation}
          nowTick={nowTick}
          language={language}
          t={t}
          emptyText={t.noClassesPublishedProf}
          renderDetails={(event) => (
            <ClassDetails event={event} language={language} showTeachers={false} />
          )}
        />
      </div>
    </PageLayout>
  );
}
