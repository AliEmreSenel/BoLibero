// Class identity helpers, kept free of the HTML scraper so client pages can
// import them without bundling the parser.

export interface ClassMeeting {
  // 0 = Sunday … 6 = Saturday, as Date.getUTCDay().
  day: number;
  start: string;
}

export interface ClassOption {
  id: string;
  code: string;
  section: string;
  title: string;
  // Who teaches it and when it usually meets, summarized from the catalog
  // window. Optional: share links and saved bundles only carry the id fields.
  teachers?: string[];
  meetings?: ClassMeeting[];
}

export const makeClassId = (code: string, section: string) =>
  `${code.trim()}::${section.trim()}`;

export const parseClassId = (id: string): ClassOption | null => {
  if (id.length > 100) return null;
  const separator = id.indexOf("::");
  if (separator < 1) return null;

  const code = id.slice(0, separator).trim();
  const section = id.slice(separator + 2).trim();
  if (!/^[a-z0-9._/-]{1,40}$/i.test(code)) return null;
  if (section && !/^(?:Cl\.|Classe)\s*[a-z0-9]+$/i.test(section)) return null;

  return { id: makeClassId(code, section), code, section, title: "" };
};
