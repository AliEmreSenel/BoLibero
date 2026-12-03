import { describe, expect, it } from "vitest";
import { enUS, it as itLocale } from "date-fns/locale";
import type { ClassOption } from "@/lib/class-id";
import {
  classesHref,
  classFromRoute,
  classHref,
  classSectionSlug,
  filterClasses,
  formatClassSummary,
  hasClassPage,
} from "@/lib/class-search";

const classes: ClassOption[] = [
  {
    id: "10277::Cl.31",
    code: "10277",
    section: "Cl.31",
    title: "MANAGEMENT CONSULTING",
    teachers: ["PENNAROLA F.", "CARNEVALE MAFFE' C."],
  },
  { id: "20127::Cl.3", code: "20127", section: "Cl.3", title: "CORPORATE FINANCE", teachers: ["D’ANGELO J."] },
  { id: "20127::Cl.12", code: "20127", section: "Cl.12", title: "CORPORATE FINANCE", teachers: ["ROSSI M."] },
];

const ids = (list: ClassOption[]) => list.map((item) => item.id);

describe("class search", () => {
  it.each(["", "   ", "… - '"])("shows every class for an empty search (%s)", (query) => {
    expect(filterClasses(classes, query)).toBe(classes);
  });

  it.each([
    ["20127", ["20127::Cl.3", "20127::Cl.12"]],
    ["corporate finance", ["20127::Cl.3", "20127::Cl.12"]],
    // A bare number also matches codes; a class number names one class.
    ["finance 12", ["20127::Cl.3", "20127::Cl.12"]],
    ["finance corporate cl 12", ["20127::Cl.12"]],
    ["Cl.12", ["20127::Cl.12"]],
    ["classe 3 20127", ["20127::Cl.3"]],
    ["class 3", ["20127::Cl.3"]],
    ["cl.03", ["20127::Cl.3"]],
    ["cl.4", []],
    ["consulting", ["10277::Cl.31"]],
    ["maffe", ["10277::Cl.31"]],
    ["dangelo", ["20127::Cl.3"]],
    ["rossi finance", ["20127::Cl.12"]],
    ["rossi consulting", []],
  ])("matches %s against code, title, class number and teachers", (query, expected) => {
    expect(ids(filterClasses(classes, query))).toEqual(expected);
  });
});

describe("class page links", () => {
  it("uses the class number in the URL and carries the search query", () => {
    expect(classHref(classes[0])).toBe("/class/10277/31");
    const href = new URL(classHref(classes[1], "corporate & finance?"), "https://example.test");
    expect(href.pathname).toBe("/class/20127/3");
    expect(href.searchParams.get("q")).toBe("corporate & finance?");
    expect(classesHref("")).toBe("/classes");
    expect(classesHref("rossi")).toBe("/classes?q=rossi");
  });

  it("resolves the URL back to the class id the events API expects", () => {
    expect(classFromRoute("10277", "31")).toMatchObject({ id: "10277::Cl.31", section: "Cl.31" });
    // Hand-written links with the published section are accepted too.
    expect(classFromRoute("10277", "Cl.31")?.id).toBe("10277::Cl.31");
    expect(classFromRoute("10277", "Classe 31")?.id).toBe("10277::Cl.31");
    for (const item of classes) {
      const [, code, section] = classHref(item).split("/").slice(1);
      expect(classFromRoute(decodeURIComponent(code), decodeURIComponent(section))?.id).toBe(item.id);
    }
  });

  it("rejects URLs that name no class", () => {
    expect(classFromRoute("10277", "")).toBeNull();
    expect(classFromRoute("10277", "Cl.")).toBeNull();
    expect(classFromRoute("10277", "3 1")).toBeNull();
    expect(classFromRoute("bad code!", "31")).toBeNull();
    expect(classFromRoute("x".repeat(41), "31")).toBeNull();
  });

  it("links only events that belong to a class section", () => {
    expect(hasClassPage({ code: "10277", section: "Cl.31" })).toBe(true);
    // Exams are published per course, without a section.
    expect(hasClassPage({ code: "10277", section: "" })).toBe(false);
    expect(hasClassPage({ code: "", section: "Cl.31" })).toBe(false);
    expect(classSectionSlug("Cl.31")).toBe("31");
  });
});

describe("class summary", () => {
  it("lists teachers and groups back-to-back meetings by weekday", () => {
    const summary = formatClassSummary(
      {
        teachers: ["ROSSI A.", "BIANCHI B."],
        meetings: [
          { day: 1, start: "16:30" },
          { day: 1, start: "18:15" },
          { day: 4, start: "13:00" },
        ],
      },
      enUS,
    );
    expect(summary).toBe("ROSSI A., BIANCHI B. · Mon 16:30/18:15, Thu 13:00");
    expect(formatClassSummary({ meetings: [{ day: 0, start: "09:00" }] }, itLocale)).toBe("dom 09:00");
    expect(formatClassSummary({}, enUS)).toBe("");
  });
});
