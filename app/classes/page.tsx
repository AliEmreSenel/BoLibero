import type { Metadata } from "next";
import { Suspense } from "react";
import { ClassesIndex } from "./ClassesIndex";
import ClassesLoading from "./loading";
import { fetchClassCatalog } from "@/lib/timetable-index";

export const revalidate = 86_400;

export const metadata: Metadata = {
  title: "Classes",
  description:
    "Search the classes taught at Bocconi University and open each one's schedule with lessons, exams, rooms and times.",
  alternates: { canonical: "/classes" },
};

export default async function ClassesPage() {
  // A total scrape failure throws so Next keeps serving the last-good ISR
  // page instead of caching the empty state for a full day.
  const classes = await fetchClassCatalog();

  return (
    <Suspense fallback={<ClassesLoading />}>
      <ClassesIndex classes={classes} />
    </Suspense>
  );
}
