import { matchesTerms, searchQuerySuffix, searchTerms } from "./search";

/** Match partial names, in any order, including names with initials. */
export function filterProfessors(professors: string[], query: string): string[] {
  const terms = searchTerms(query);
  if (terms.length === 0) return professors;

  return professors.filter((name) => matchesTerms(name, terms));
}

export function professorInitials(name: string): string {
  return name
    .split(/[\s.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export function professorsHref(query: string): string {
  return `/professors${searchQuerySuffix(query)}`;
}

export function professorHref(name: string, query: string): string {
  return `/professor/${encodeURIComponent(name)}${searchQuerySuffix(query)}`;
}
