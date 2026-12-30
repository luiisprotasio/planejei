import { render, screen } from "@testing-library/react";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { compareScores } from "../../../shared/recommend.ts";
import { catalog, profiles } from "../data.ts";
import { ScoresLink } from "./ScoresLink.tsx";
import { fit } from "./suggestionsData.ts";

const root = join(import.meta.dirname, "../../..");
const doc = readFileSync(join(root, "docs/notas.md"), "utf8");
const form = readFileSync(join(root, ".github/ISSUE_TEMPLATE/area_score.yml"), "utf8");

test("the link of the site opens the document, and the document opens the form", () => {
  render(<ScoresLink />);
  const href = screen.getByRole<HTMLAnchorElement>("link", { name: "Entenda as notas e sugira mudanças" }).href;
  expect(existsSync(join(root, href.split("/blob/main/")[1]!))).toBe(true);
  expect(doc).toContain("issues/new?template=area_score.yml");
});

test("the document and the form have the areas of the site", () => {
  const names = profiles.map(({ name }) => name);
  const areas = doc.split("## As áreas")[1]!.split('"Pesquisa e Teoria')[0]!;
  expect([...areas.matchAll(/^- (.+)$/gm)].map(([, name]) => name)).toEqual(names);
  const options = form.split("id: area")[1]!.split("validations:")[0]!;
  expect([...options.matchAll(/^ +- (.+)$/gm)].map(([, name]) => name)).toEqual(names);
});

test("the examples and the counts of the document are the ones of the data", () => {
  const rows = [...doc.matchAll(/^\| (\d+)(?: (?:e|a) (\d+))? \| [^|]+ \| (.+) \((\w+)\) em (.+) \|$/gm)];
  expect(rows).toHaveLength(7);
  for (const [, from, to = from, name, code, area] of rows) {
    expect(catalog.subjects[code!]!.name).toBe(name);
    const score = fit.subjects[code!]!.scores[profiles.find((each) => each.name === area)!.id] ?? 0;
    expect(score, `${code} em ${area}`).toBeGreaterThanOrEqual(Number(from));
    expect(score, `${code} em ${area}`).toBeLessThanOrEqual(Number(to));
  }

  const scored = Object.keys(fit.subjects).filter((code) => fit.subjects[code]);
  const withSyllabus = scored.filter((code) => catalog.subjects[code]!.syllabus);
  expect(doc).toContain(`Das ${scored.length} matérias com nota, ${withSyllabus.length} têm ementa`);
  expect(doc).toContain(`São ${Object.values(fit.topics).filter(Boolean).length} temas`);
});

test("the example of the order with two areas is the one of the site", () => {
  const [, a, b, c, d] = doc.match(/(\d+) e (\d+) \([\d,]+\) vêm antes de (\d+) e (\d+) \(/)!;
  expect(compareScores([Number(a), Number(b)], [Number(c), Number(d)])).toBeLessThan(0);
});
