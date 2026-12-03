"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { it, enUS } from "date-fns/locale";
import { useSearchParams } from "next/navigation";
import { CalendarCheck, CalendarPlus, Check, Link2, RefreshCw } from "lucide-react";
import { PageLayout } from "@/components/page-layout";
import { DetailHeader, headerActionClass } from "@/components/detail-header";
import { EventCalendar, eventStartMinutes } from "@/components/event-calendar";
import {
  ClassSessionDetails,
  eventCourseTitle,
  roomHref,
  roomLabel,
} from "@/components/class-item";
import { useCalendarNavigation } from "@/lib/use-calendar-navigation";
import { useMonthEvents } from "@/lib/use-month-events";
import { fill, useTranslation } from "@/lib/i18n";
import { SAVED_CLASSES_KEY, safeGetItem, safeSetItem, useLanguage } from "@/lib/settings";
import { isLinkableRoomName, MAX_CLASSES } from "@/lib/constants";
import { formatDuration, formatMinutes } from "@/lib/availability";
import { normalizeTime, romeDateKey, romeMinutes } from "@/lib/time";
import type { ClassOption } from "@/lib/class-id";
import { classesHref, classHref } from "@/lib/class-search";
import { professorHref } from "@/lib/professor-search";
import { cn } from "@/lib/utils";

interface ClassCalendarProps {
  // From the search index; the title is empty when the class is not in it.
  classInfo: ClassOption;
  // Sections of the same course, e.g. ["Cl.1", "Cl.12"].
  otherSections: string[];
}

type BundleState = "absent" | "present" | "full";

// The class bundle shared with the calendar builder and My Schedule.
const readBundle = (): ClassOption[] => {
  try {
    const saved = JSON.parse(safeGetItem(SAVED_CLASSES_KEY) || "[]");
    return Array.isArray(saved)
      ? saved.filter((item): item is ClassOption => typeof item?.id === "string")
      : [];
  } catch {
    return [];
  }
};

const bundleState = (saved: ClassOption[], id: string): BundleState =>
  saved.some((item) => item.id === id)
    ? "present"
    : saved.length >= MAX_CLASSES
      ? "full"
      : "absent";

export default function ClassCalendar({ classInfo, otherSections }: ClassCalendarProps) {
  const searchParams = useSearchParams();
  const query = searchParams.get("q") ?? "";
  const navigation = useCalendarNavigation();
  const { currentMonth } = navigation;
  const { events, loading, failed, reload } = useMonthEvents(
    { class: classInfo.id },
    currentMonth,
  );
  const [copied, setCopied] = useState(false);
  const [nowTick, setNowTick] = useState(0);
  // Unknown until the saved bundle is read after mount.
  const [bundle, setBundle] = useState<BundleState | null>(null);
  const [language, setLanguage] = useLanguage();

  const t = useTranslation(language);
  const locale = language === "it" ? it : enUS;

  useEffect(() => {
    const id = setInterval(() => setNowTick((tick) => tick + 1), 60_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    setBundle(bundleState(readBundle(), classInfo.id));
  }, [classInfo.id]);

  const todayKey = romeDateKey();
  const now = useMemo(() => {
    void nowTick;
    return romeMinutes();
  }, [nowTick]);

  // Exams come without a section; lessons carry this class's own.
  const lessons = useMemo(() => events.filter((event) => event.class), [events]);
  const courseTitle =
    classInfo.title ||
    (lessons[0] ? eventCourseTitle(lessons[0]) : "") ||
    `${classInfo.code} ${classInfo.section}`;
  const teachers = useMemo(
    () =>
      classInfo.teachers?.length
        ? classInfo.teachers
        : [...new Set(lessons.flatMap((event) => event.teachers))].slice(0, 3),
    [classInfo.teachers, lessons],
  );
  const monthKey = format(currentMonth, "yyyy-MM");
  const lessonsThisMonth = lessons.filter((event) => event.date.startsWith(monthKey)).length;

  const nextEvent = useMemo(() => {
    const nowTime = formatMinutes(now);
    return [...events]
      .filter(
        (event) =>
          event.date > todayKey ||
          (event.date === todayKey && (normalizeTime(event.start) ?? "") > nowTime),
      )
      .sort(
        (a, b) => a.date.localeCompare(b.date) || eventStartMinutes(a) - eventStartMinutes(b),
      )[0];
  }, [events, todayKey, now]);

  const band = useMemo(() => {
    if (!nextEvent) return null;
    const isToday = nextEvent.date === todayKey;
    const dayLabel = isToday ? t.today : format(parseISO(nextEvent.date), "EEE d MMM", { locale });
    const room = nextEvent.rooms.find((candidate) => isLinkableRoomName(candidate.roomName));
    const parts = [room ? roomLabel(room) : nextEvent.room_raw];
    if (isToday)
      parts.push(fill(t.inDuration, { d: formatDuration(eventStartMinutes(nextEvent) - now) }));
    return {
      tone: "ink" as const,
      href: room ? roomHref(room.building, room.roomName) : undefined,
      content: (
        <span>
          <strong>
            {nextEvent.class ? t.nextClassLabel : t.nextExamLabel}: {dayLabel}{" "}
            {normalizeTime(nextEvent.start) ?? nextEvent.start}
          </strong>{" "}
          · {parts.filter(Boolean).join(" · ")}
        </span>
      ),
    };
  }, [nextEvent, todayKey, now, t, locale]);

  const toggleBundle = () => {
    const saved = readBundle();
    const state = bundleState(saved, classInfo.id);
    if (state === "full") {
      setBundle(state);
      return;
    }
    const next =
      state === "present"
        ? saved.filter((item) => item.id !== classInfo.id)
        : [...saved, { ...classInfo, title: courseTitle }];
    safeSetItem(SAVED_CLASSES_KEY, JSON.stringify(next));
    setBundle(bundleState(next, classInfo.id));
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard blocked: keep the label unchanged.
    }
  };

  const inBundle = bundle === "present";

  return (
    <PageLayout language={language} onLanguageChange={setLanguage}>
      <div className="mx-auto w-full max-w-[1240px] px-3 pb-5 sm:px-6 sm:pt-5">
        <DetailHeader
          mobileTitle={t.classDetailTitle}
          backHref={classesHref(query)}
          backLabel={t.allClasses}
          title={courseTitle}
          subtitle={
            <>
              <span className="tabular-nums">{classInfo.code}</span> · {classInfo.section}
              {teachers.map((name) => (
                <Fragment key={name}>
                  {" · "}
                  <Link
                    href={professorHref(name, "")}
                    className="font-semibold text-free-soft-foreground underline underline-offset-2"
                  >
                    {name}
                  </Link>
                </Fragment>
              ))}
              {!loading && ` · ${fill(t.lessonsThisMonth, { n: lessonsThisMonth })}`}
            </>
          }
          band={band}
          actions={
            <>
              <button
                type="button"
                onClick={toggleBundle}
                disabled={bundle === null || bundle === "full"}
                aria-pressed={inBundle}
                title={
                  bundle === "full"
                    ? fill(t.capReached, { max: MAX_CLASSES })
                    : inBundle
                      ? t.removeClass
                      : undefined
                }
                className={cn(
                  headerActionClass,
                  inBundle && "text-free-soft-foreground sm:border-free-border sm:bg-free-tint",
                )}
              >
                {inBundle ? (
                  <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                )}
                <span className="sr-only sm:not-sr-only">
                  {inBundle ? t.inMyClasses : t.addToMyClasses}
                </span>
              </button>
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
          events={events}
          loading={loading}
          failed={failed}
          navigation={navigation}
          nowTick={nowTick}
          language={language}
          t={t}
          emptyText={t.noClassesPublishedClass}
          renderDetails={(event) => (
            <ClassSessionDetails event={event} courseTitle={courseTitle} language={language} />
          )}
        />

        {otherSections.length > 0 && (
          <nav aria-label={t.otherSections} className="mt-4 text-sm text-muted-foreground">
            {t.otherSections}:{" "}
            {otherSections.map((section, index) => (
              <Fragment key={section}>
                {index > 0 && " · "}
                <Link
                  href={classHref({ code: classInfo.code, section }, query)}
                  className="inline-block py-1 font-semibold text-foreground underline underline-offset-2"
                >
                  {section}
                </Link>
              </Fragment>
            ))}
          </nav>
        )}
      </div>
    </PageLayout>
  );
}
