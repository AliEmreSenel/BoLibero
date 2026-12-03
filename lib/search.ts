/** Folds accents, case and punctuation so typed queries match published names. */
export const normalizeSearch = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ");

/** Query terms; empty when the query has no letters or digits. */
export const searchTerms = (query: string) => normalizeSearch(query).split(/\s+/).filter(Boolean);

/** Whether every term appears in the text, ignoring spaces inside the text. */
export const matchesTerms = (text: string, terms: string[]) => {
  const searchable = normalizeSearch(text).replace(/\s+/g, "");
  return terms.every((term) => searchable.includes(term));
};

/** "?q=…" for a search page or a detail page that links back to it. */
export function searchQuerySuffix(query: string): string {
  return query ? `?${new URLSearchParams({ q: query })}` : "";
}
