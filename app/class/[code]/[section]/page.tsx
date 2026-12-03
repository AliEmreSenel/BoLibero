import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import ClassCalendar from "./ClassCalendar";
import ClassLoading from "./loading";
import { SITE_URL } from "@/lib/site";
import { decodeRouteParam } from "@/lib/utils";
import type { ClassOption } from "@/lib/class-id";
import { classFromRoute, classHref } from "@/lib/class-search";
import { fetchClassCatalog } from "@/lib/timetable-index";

// The page body is a static client shell (schedule data is fetched in the
// browser), so shell renders are hourly-cached.
export const revalidate = 3600;

type Props = {
  params: Promise<{ code: string; section: string }>;
};

// Generate each page on its first visit, then serve its HTML and metadata
// from the hourly ISR cache instead of rebuilding hundreds of pages on deploy.
export function generateStaticParams() {
  return [];
}

async function resolveClass(code: string, section: string) {
  const requested = classFromRoute(decodeRouteParam(code), decodeRouteParam(section));
  if (!requested) notFound();

  let catalog: ClassOption[] | null = null;
  try {
    catalog = await fetchClassCatalog();
  } catch (error) {
    // The schedule itself loads in the browser; only the title and the
    // other classes of the course come from the index.
    console.error("Class page: timetable index unavailable:", error);
  }
  const listed = catalog?.find((item) => item.id === requested.id);

  return {
    classInfo: listed ?? requested,
    otherSections: (catalog ?? [])
      .filter((item) => item.code === requested.code && item.id !== requested.id)
      .map((item) => item.section),
    // Classes outside the index window still show their schedule (a bundle
    // can hold one that just ended), but stay out of search engines.
    unlisted: catalog !== null && !listed,
  };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code, section } = await params;
  const { classInfo, unlisted } = await resolveClass(code, section);

  const name = classInfo.title
    ? `${classInfo.title} (${classInfo.code}, ${classInfo.section})`
    : `${classInfo.code} ${classInfo.section}`;
  const title = `${name} · Class Schedule`;
  const description = `Schedule for ${name} at Bocconi University: lesson and exam dates, times and classrooms from the university timetable.`;
  const path = classHref(classInfo);

  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      url: `${SITE_URL}${path}`,
    },
    ...(unlisted ? { robots: { index: false } } : {}),
  };
}

export default async function ClassPage({ params }: Props) {
  const { code, section } = await params;
  const { classInfo, otherSections } = await resolveClass(code, section);
  return (
    <Suspense fallback={<ClassLoading />}>
      <ClassCalendar classInfo={classInfo} otherSections={otherSections} />
    </Suspense>
  );
}
