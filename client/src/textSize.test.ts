import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

// The text size chosen in the browser only reaches what is measured in rem or em, not in px.
const read = (path: string) =>
  readFileSync(join(import.meta.dirname, path), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const sheets = globSync("**/*.css", { cwd: import.meta.dirname }).map((path) => [path, read(path)] as const);

const matching = (css: string, pattern: RegExp) => [...css.matchAll(pattern)].map(([found]) => found.trim());

test.each(sheets)("%s has no text size in px", (_, css) => {
  expect(matching(css, /(?<![\w-])font(-size)?:[^;}]*\dpx[^;}]*/g)).toEqual([]);
});

test.each(sheets)("%s has no fixed height in px for a field, so large text is not cut", (_, css) => {
  const fields = matching(css, /[^{}]*\b(select|input)\b[^{}]*\{[^}]*\}/g).filter((block) =>
    /(?<![\w-])height:\s*(4|5)\dpx/.test(block),
  );
  expect(fields).toEqual([]);
});

test("the facade of the home screen grows with its text", () => {
  const styles = read("styles.css");
  expect(read("home/Facade.tsx")).not.toMatch(/--width[^,}]*px`/);
  expect(styles).not.toMatch(/column-gap:\s*32px/);
  expect(styles).not.toMatch(/minmax\(96px/);
  expect(read("home/Facade.tsx")).not.toContain("minmax(96px");
});

// "Empreendedorismo" alone is wider than a phone with text at 200%, and it would push the page sideways.
test("the name of an area breaks instead of widening the page", () => {
  expect(read("start/start.css")).toMatch(/\n\.start-option \{[^}]*overflow-wrap:\s*anywhere/);
});

test("a long word breaks instead of leaving the screen", () => {
  expect(read("styles.css")).toMatch(/\nbody \{[^}]*overflow-wrap:\s*break-word/);
});

// With text at 200% on a phone these rows do not fit: without wrapping, words and values are cut in the middle.
test.each([".semester > summary", ".subject-controls", ".plan-status"])("%s wraps instead of squeezing", (selector) => {
  const rule = new RegExp(`\\n${selector} \\{[^}]*flex-wrap:\\s*wrap`);
  expect(read("plan/semesters.css")).toMatch(rule);
});
