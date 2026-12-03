import { format, type Locale } from "date-fns";
import { makeClassId, parseClassId, type ClassOption } from "./class-id";
import { matchesTerms, searchQuerySuffix, searchTerms } from "./search";

type ClassRef = Pick<ClassOption, "code" | "section">;

const SECTION_PREFIX = /^(?:Cl\.|Classe)\s*/i;

// "Cl.12", "cl 12", "classe 12" or "class 12" in a query names one class
// number exactly; a bare "12" would also match codes such as 20127.
const SECTION_QUERY = /(?:^|[^\p{L}\p{N}])(?:cl|classe?)\.?\s*(\d+)(?![\p{L}\p{N}])/iu;

const sameSection = (section: string, number: string) =>
  Number(classSectionSlug(section)) === Number(number);

/** Match course code, title, class number and teachers, in any order. */
export function filterClasses<T extends ClassOption>(classes: T[], query: string): T[] {
  const section = query.match(SECTION_QUERY);
  const terms = searchTerms(section ? query.replace(section[0], " ") : query);
  if (!section && terms.length === 0) return classes;

  return classes.filter(
    (item) =>
      (!section || sameSection(item.section, section[1])) &&
      matchesTerms([item.code, item.section, item.title, ...(item.teachers ?? [])].join(" "), terms),
  );
}

/** "Cl.31" → "31", the class number used in class page URLs. */
export const classSectionSlug = (section: string) => section.trim().replace(SECTION_PREFIX, "");

export function classesHref(query: string): string {
  return `/classes${searchQuerySuffix(query)}`;
}

export function classHref(item: ClassRef, query = ""): string {
  return `/class/${encodeURIComponent(item.code)}/${encodeURIComponent(
    classSectionSlug(item.section),
  )}${searchQuerySuffix(query)}`;
}

/** Whether an event or catalog entry has its own class page. */
export const hasClassPage = (item: ClassRef) =>
  Boolean(item.section) && classFromRoute(item.code, item.section) !== null;

/**
 * The class a "/class/[code]/[section]" URL names, or null. The section is
 * the class number; a "Cl." prefix is accepted for hand-written links.
 */
export function classFromRoute(code: string, section: string): ClassOption | null {
  const slug = classSectionSlug(section);
  if (!/^[a-z0-9]+$/i.test(slug)) return null;
  return parseClassId(makeClassId(code, `Cl.${slug}`));
}

/**
 * Teachers and usual meeting times, e.g. "ROSSI A. · Mon 16:30/18:15, Thu 13:00".
 * Back-to-back sessions on one day share the weekday.
 */
export function formatClassSummary(
  item: Pick<ClassOption, "teachers" | "meetings">,
  locale: Locale,
): string {
  // 1 Jan 2024 is a Monday; day is 0 = Sunday … 6 = Saturday.
  const weekday = (day: number) => format(new Date(2024, 0, 1 + ((day + 6) % 7)), "EEE", { locale });
  const days = (item.meetings ?? []).reduce<Array<{ day: number; starts: string[] }>>(
    (result, meeting) => {
      const last = result[result.length - 1];
      if (last && last.day === meeting.day) last.starts.push(meeting.start);
      else result.push({ day: meeting.day, starts: [meeting.start] });
      return result;
    },
    [],
  );
  return [
    (item.teachers ?? []).join(", "),
    days.map(({ day, starts }) => `${weekday(day)} ${starts.join("/")}`).join(", "),
  ]
    .filter(Boolean)
    .join(" · ");
}
