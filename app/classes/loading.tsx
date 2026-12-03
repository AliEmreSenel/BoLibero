"use client";

import { useLanguage } from "@/lib/settings";
import { useTranslation } from "@/lib/i18n";
import { ClassesPageLayout } from "./ClassesPageLayout";

export default function ClassesLoading() {
  const [language, setLanguage] = useLanguage();
  const t = useTranslation(language);

  return (
    <ClassesPageLayout language={language} onLanguageChange={setLanguage}>
      <div role="status" aria-busy="true">
        <span className="sr-only">{t.loadingClasses}</span>
        <div aria-hidden="true">
          <div className="mb-4 rounded-2xl border bg-card">
            <div className="p-3">
              <div className="h-[42px] animate-pulse rounded-[10px] bg-muted" />
            </div>
            <div className="border-t px-3 py-2.5">
              <div className="h-5 w-32 animate-pulse rounded bg-muted" />
            </div>
          </div>
          <div className="overflow-hidden rounded-2xl border bg-card">
            {Array.from({ length: 10 }, (_, index) => (
              <div key={index} className="flex min-h-14 items-center gap-3 border-b px-3 py-2.5 last:border-b-0">
                <div className="hidden h-6 w-[58px] shrink-0 animate-pulse rounded-[7px] bg-muted sm:block" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="h-4 w-56 max-w-[70%] animate-pulse rounded bg-muted" />
                  <div className="h-3 w-40 max-w-[50%] animate-pulse rounded bg-muted" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ClassesPageLayout>
  );
}
