import type { Catalog, Entry, Pathway } from "../../../shared/types.ts";

export type Kind = "all" | "required" | "other";

export type Row = { code: string; name: string; entry: Entry; keys: string[] };

/** No accents, no case, single spaces: what the person types is compared this way. */
export function normalize(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}

export function nameOf(catalog: Catalog, code: string) {
  return catalog.subjects[code]?.name ?? code;
}

/** Subjects of the pathway, by period and then by name. Those without a period come last. */
export function pathwayRows(catalog: Catalog, pathway: Pathway): Row[] {
  return Object.entries(pathway.subjects)
    .map(([code, entry]) => {
      const name = nameOf(catalog, code);
      return { code, name, entry, keys: [normalize(code), normalize(name)] };
    })
    .sort(
      (a, b) =>
        (a.entry.period ?? Infinity) - (b.entry.period ?? Infinity) || a.name.localeCompare(b.name, "pt-BR"),
    );
}

export function filterRows(rows: Row[], query: string, kind: Kind) {
  const wanted = normalize(query);
  return rows.filter(
    ({ entry, keys }) =>
      (kind === "all" || (entry.period !== null) === (kind === "required")) &&
      keys.some((key) => key.includes(wanted)),
  );
}

/** For each subject, the ones of the pathway that ask for it. Unpublished prerequisites are not here. */
export function unlockedBy(rows: Row[]) {
  const unlocks = new Map<string, string[]>();
  for (const { code, entry } of rows) {
    for (const prerequisite of entry.prerequisites ?? []) {
      unlocks.set(prerequisite, [...(unlocks.get(prerequisite) ?? []), code]);
    }
  }
  return unlocks;
}
