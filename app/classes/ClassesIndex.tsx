"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, GraduationCap, Search, X } from "lucide-react";
import { enUS, it } from "date-fns/locale";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/lib/settings";
import { useTranslation } from "@/lib/i18n";
import type { ClassOption } from "@/lib/class-id";
import { classHref, filterClasses, formatClassSummary } from "@/lib/class-search";
import { ClassesPageLayout } from "./ClassesPageLayout";

interface ClassesIndexProps {
  classes: ClassOption[];
}

export function ClassesIndex({ classes }: ClassesIndexProps) {
  const [language, setLanguage] = useLanguage();
  const searchParams = useSearchParams();
  const urlQuery = searchParams.get("q") ?? "";
  const [query, setQuery] = useState(urlQuery);
  const searchRef = useRef<HTMLInputElement>(null);
  const t = useTranslation(language);
  const locale = language === "it" ? it : enUS;

  // Restore shared links and Back/Forward navigation. Typing updates local
  // state immediately while Next syncs the native history update.
  useEffect(() => setQuery(urlQuery), [urlQuery]);

  // The full list is long: keep typing responsive while the results update.
  const deferredQuery = useDeferredValue(query);
  const visible = useMemo(() => filterClasses(classes, deferredQuery), [classes, deferredQuery]);

  const updateQuery = (value: string) => {
    setQuery(value);
    const url = new URL(window.location.href);
    if (value) url.searchParams.set("q", value);
    else url.searchParams.delete("q");
    // Keep one history entry for the search, without refetching the timetable.
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  };

  const clearSearch = () => {
    updateQuery("");
    searchRef.current?.focus();
  };

  return (
    <ClassesPageLayout language={language} onLanguageChange={setLanguage}>
      <section aria-label={t.classesSearchLabel} className="mb-4 rounded-2xl border bg-card">
        <div className="p-3">
          <div className="relative">
            <label htmlFor="class-search" className="sr-only">
              {t.classesSearchLabel}
            </label>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              ref={searchRef}
              id="class-search"
              type="search"
              autoComplete="off"
              value={query}
              onChange={(event) => updateQuery(event.target.value)}
              placeholder={t.classesSearchPlaceholder}
              aria-controls="class-results"
              className="h-[42px] rounded-[10px] pl-9 pr-11 text-base sm:text-sm [&::-webkit-search-cancel-button]:appearance-none"
            />
            {query && (
              <button
                type="button"
                onClick={clearSearch}
                aria-label={t.clearClassSearch}
                className="absolute right-0 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
        <p role="status" aria-atomic="true" className="border-t px-3 py-2.5 text-sm text-muted-foreground">
          <strong className="text-foreground">{visible.length}</strong>{" "}
          {visible.length === 1 ? t.classFound : t.classesFound}
        </p>
      </section>

      <div id="class-results">
        {visible.length === 0 ? (
          <section className="rounded-2xl border bg-card px-5 py-12 text-center">
            <GraduationCap className="mx-auto mb-3 h-8 w-8 text-muted-foreground" aria-hidden="true" />
            <h2 className="text-lg font-bold">
              {classes.length === 0 ? t.classesNotPublished : t.classesEmpty}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {classes.length === 0 ? t.classesNotPublishedHint : t.classesEmptyHint}
            </p>
            {query && classes.length > 0 && (
              <button
                type="button"
                onClick={clearSearch}
                className="mt-4 min-h-11 rounded-[10px] bg-free-soft px-4 text-sm font-semibold text-free-soft-foreground hover:bg-free-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {t.clearClassSearch}
              </button>
            )}
          </section>
        ) : (
          <ul className="overflow-hidden rounded-2xl border bg-card">
            {visible.map((item) => {
              const summary = formatClassSummary(item, locale);
              return (
                // Off-screen rows skip layout, so the full list stays cheap on phones.
                <li key={item.id} className="border-b last:border-b-0 [contain-intrinsic-size:auto_56px] [content-visibility:auto]">
                  <Link
                    href={classHref(item, query)}
                    prefetch={false}
                    className="group flex min-h-14 items-center gap-2 px-3 py-2 hover:bg-free-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:gap-3 sm:py-2.5"
                  >
                    <span className="hidden min-w-[58px] shrink-0 rounded-[7px] bg-muted px-1.5 py-0.5 text-center text-[13px] font-bold tabular-nums sm:inline">
                      {item.code}
                    </span>
                    <div className="min-w-0 flex-1">
                      <h2 className="text-[13px] leading-snug sm:text-base">
                        <strong className="font-semibold">{item.title}</strong>{" "}
                        <span className="whitespace-nowrap text-xs font-normal text-muted-foreground">
                          · {item.section}
                        </span>
                      </h2>
                      <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground sm:text-xs">
                        <span className="sm:hidden">
                          {item.code}
                          {summary ? " · " : ""}
                        </span>
                        {summary}
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-free-soft-foreground" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </ClassesPageLayout>
  );
}
