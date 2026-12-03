import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Language } from "@/lib/i18n";
import type { ClassOption } from "@/lib/class-id";

const state = vi.hoisted(() => ({
  query: "",
  pathname: "/classes",
  language: "en" as Language,
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(state.query ? { q: state.query } : {}),
  usePathname: () => state.pathname,
}));

vi.mock("@/lib/settings", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/settings")>(),
  useLanguage: () => [state.language, vi.fn()],
}));

import { ClassesIndex } from "@/app/classes/ClassesIndex";
import ClassesLoading from "@/app/classes/loading";
import ClassesError from "@/app/classes/error";
import ClassCalendar from "@/app/class/[code]/[section]/ClassCalendar";
import { classesHref, classHref } from "@/lib/class-search";

const classes: ClassOption[] = [
  {
    id: "11991::Cl.14",
    code: "11991",
    section: "Cl.14",
    title: "PUBLIC LAW - FUNDAMENTALS B",
    teachers: ["LUBELLO V."],
    meetings: [{ day: 4, start: "13:45" }, { day: 5, start: "12:00" }],
  },
  { id: "11991::Cl.15", code: "11991", section: "Cl.15", title: "PUBLIC LAW - FUNDAMENTALS B" },
  { id: "20127::Cl.3", code: "20127", section: "Cl.3", title: "CORPORATE FINANCE", teachers: ["D’ANGELO J."] },
];

const renderIndex = (list = classes) =>
  renderToStaticMarkup(createElement(ClassesIndex, { classes: list }));
const escaped = (href: string) => href.replace(/&/g, "&amp;");

beforeEach(() => {
  state.query = "";
  state.pathname = "/classes";
  state.language = "en";
});

describe("class search page", () => {
  it("restores a shared query, filters the list and links to the class schedule", () => {
    state.query = "public law cl 14";
    const markup = renderIndex();

    expect(markup).toContain('value="public law cl 14"');
    expect(markup).toContain(`href="${escaped(classHref(classes[0], state.query))}"`);
    expect(markup).not.toContain(classHref(classes[1]));
    expect(markup).toContain("class found");
    expect(markup).not.toContain("classes found");
    expect(markup).toContain("LUBELLO V. · Thu 13:45, Fri 12:00");
    expect(markup).toContain('for="class-search"');
    expect(markup).toContain('aria-controls="class-results"');
    expect(markup).toContain('aria-label="Clear class search"');
  });

  it("finds classes by professor and lists every class without a query", () => {
    state.query = "dangelo";
    expect(renderIndex()).toContain(classHref(classes[2], state.query));

    state.query = "";
    const all = renderIndex();
    expect(all).toContain("<strong class=\"text-foreground\">3</strong>");
    for (const item of classes) expect(all).toContain(`href="${classHref(item)}"`);
  });

  it("distinguishes an unmatched query from an empty published timetable", () => {
    state.query = "missing";
    const noMatch = renderIndex();
    expect(noMatch).toContain("No classes found");
    expect(noMatch).toContain("Try the course code");

    const empty = renderIndex([]);
    expect(empty).toContain("No classes in the published timetable yet");
    expect(empty).not.toContain("Try the course code");
  });

  it("renders the translated search, plural result count and timetable coverage", () => {
    state.language = "it";
    const markup = renderIndex();
    expect(markup).toContain("Cerca corsi");
    expect(markup).toContain("classi trovate");
    expect(markup).toContain("gio 13:45, ven 12:00");
    expect(markup).toContain("91 giorni");
  });

  it("shows an accessible loading state and a separate retryable error state", () => {
    const loading = renderToStaticMarkup(createElement(ClassesLoading));
    expect(loading).toContain("Loading classes");
    expect(loading).toContain('aria-busy="true"');

    const error = renderToStaticMarkup(createElement(ClassesError, {
      error: new Error("upstream unavailable"),
      reset: vi.fn(),
    }));
    expect(error).toContain('role="alert"');
    expect(error).toContain("Try again");
    expect(error).not.toContain("No classes found");
  });
});

describe("class schedule page", () => {
  const renderCalendar = (otherSections: string[] = []) =>
    renderToStaticMarkup(createElement(ClassCalendar, { classInfo: classes[0], otherSections }));

  it("keeps the classes navigation active and restores the query from a schedule", () => {
    state.pathname = "/class/11991/14";
    state.query = "public law";
    const markup = renderCalendar();

    const classesNav = markup.match(/<a\b[^>]*>/g)
      ?.find((tag) => tag.includes('href="/classes"'));
    expect(classesNav).toContain('aria-current="page"');
    expect(markup).toContain(`href="${classesHref(state.query)}"`);

    state.query = "";
    expect(renderCalendar()).toContain('href="/classes"');
  });

  it("shows the course, class number and teachers, with links to the other classes", () => {
    state.pathname = "/class/11991/14";
    state.query = "public law";
    const markup = renderCalendar(["Cl.15", "Cl.40"]);

    expect(markup).toContain("PUBLIC LAW - FUNDAMENTALS B");
    expect(markup).toContain("Cl.14");
    expect(markup).toContain('href="/professor/LUBELLO%20V."');
    expect(markup).toContain("Other classes of this course");
    expect(markup).toContain(`href="${classHref({ code: "11991", section: "Cl.40" }, state.query)}"`);
    expect(markup).toContain("Add to my classes");
  });
});
