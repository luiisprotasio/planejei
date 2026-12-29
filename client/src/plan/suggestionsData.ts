import fitJson from "../../../data/fit.json";
import type { Fit, Suggestion } from "../../../shared/types.ts";
import { readableName } from "../home/facade.ts";

// JSON imports lose the exact types; shared/fit.test.ts checks the file.
export const fit = fitJson as unknown as Fit;

// The source repeats a theme under the name of each offering: "TCC – ", "TSI: " and so on.
const PREFIX =
  /^(?:TCC(?:\/TSI)?(?:\/TECC)?|TSI|TEI [IVX]+|TOPICOS (?:ESPECIAIS )?EM [A-Z ]+?|TOP\. ESP\. EM INFORMATICA [IVX]+)\s*[:–-]\s*/;
const SUFFIX = /\s*\((?:FLEX|[A-Z]{3}\d{3})\)$/;

const plain = (title: string) => title.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Of two spellings of a theme, the one in mixed case and with more accents. */
function better(title: string, other: string) {
  const mixed = (text: string) => Number(text !== text.toUpperCase());
  return (mixed(title) - mixed(other) || title.normalize("NFD").length - other.normalize("NFD").length) > 0;
}

export function themes(titles: string[]) {
  const found = new Map<string, string>();
  for (const raw of titles) {
    const title = raw.replace(PREFIX, "").replace(SUFFIX, "");
    const key = plain(title);
    const other = found.get(key);
    if (other === undefined || better(title, other)) found.set(key, title);
  }
  return [...found.values()].map(readableName).sort((a, b) => a.localeCompare(b, "pt-BR"));
}

export function needsReview(suggestions: Suggestion[], data: Fit = fit) {
  // A subject of topics is scored by its themes; the others, by their code.
  return suggestions.some(({ code, topics }) =>
    (topics.length > 0 ? topics.map((title) => data.topics[title]) : [data.subjects[code]]).some(
      (entry) => entry?.reviewed === false,
    ),
  );
}
