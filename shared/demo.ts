import { readFileSync } from "node:fs";
import { recommend } from "./recommend.ts";
import type { Catalog, Fit, Profile, Suggestion } from "./types.ts";

const LEVEL_LABELS = { high: "destaque", medium: "boa opção", low: "relacionada" };
const SHOWN_TOPICS = 3;

function readJson<T>(relativePath: string): T {
  return JSON.parse(readFileSync(new URL(relativePath, import.meta.url), "utf8")) as T;
}

const [course, version, pathway, profileIds, completed = ""] = process.argv.slice(2);

if (!profileIds) {
  console.error("Uso: node shared/demo.ts curso versão percurso perfil[,perfil] [códigos,concluídos]");
  process.exit(1);
}

const result = recommend(
  readJson<Catalog>("../data/catalog.json"),
  readJson<Fit>("../data/fit.json"),
  readJson<Profile[]>("../data/profiles.json"),
  {
    course,
    version,
    pathway,
    profiles: profileIds.split(","),
    completed: completed.split(",").filter(Boolean),
    planned: [],
  },
);

function printSuggestion(item: Suggestion, index: number) {
  const hidden = item.topics.length - SHOWN_TOPICS;
  const rest = hidden > 0 ? ` e mais ${hidden}` : "";
  const term = item.topicTerm ? ` (${item.topicTerm})` : "";
  const topics = item.topics.length > 0 ? ` [temas${term}: ${item.topics.slice(0, SHOWN_TOPICS).join("; ")}${rest}]` : "";
  console.log(`${index + 1}. ${item.code} ${item.name} (${LEVEL_LABELS[item.level]})${topics}`);
  for (const reason of item.reasons) console.log(`   motivo: ${reason}`);
  for (const warning of item.warnings) console.log(`   aviso: ${warning}`);
}

result.available.slice(0, 10).forEach(printSuggestion);

if (result.topics.length > 0) {
  console.log("\nTópicos com tema da sua área:");
  result.topics.slice(0, 5).forEach(printSuggestion);
}

if (result.unknownCodes.length > 0) {
  console.log(`Códigos fora do catálogo, ignorados: ${result.unknownCodes.join(", ")}`);
}
