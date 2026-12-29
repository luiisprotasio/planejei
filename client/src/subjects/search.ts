import type { Catalog, Entry, Pathway } from "../../../shared/types.ts";
import { nameOf } from "../home/facade.ts";

export type Kind = "all" | "required" | "other";

export type Row = { code: string; name: string; entry: Entry; keys: string[] };

/** No accents, no case, single spaces: what the person types is compared this way. */
export function normalize(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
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

/** The letters at the start of the code. */
export function sectorOf(code: string) {
  return /^([A-Z]+)\d/.exec(code)?.[1] ?? "Outros";
}

/** How many subjects each sector has in these rows: DCC first, then from the largest to the smallest. */
export function sectorsOf(rows: Row[]) {
  const counts = new Map<string, number>();
  for (const { code } of rows) {
    const id = sectorOf(code);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return [...counts]
    .map(([id, count]) => ({ id, count }))
    .sort((a, b) => Number(b.id === "DCC") - Number(a.id === "DCC") || b.count - a.count || a.id.localeCompare(b.id));
}

/** An empty `sector` is all of them. */
export function filterRows(rows: Row[], query: string, kind: Kind, sector = "") {
  const wanted = normalize(query);
  return rows.filter(
    ({ code, entry, keys }) =>
      (sector === "" || sectorOf(code) === sector) &&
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
