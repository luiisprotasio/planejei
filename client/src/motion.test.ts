import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

// Vitest imports CSS as empty text, so this reads the files.
const read = (path: string) => readFileSync(join(import.meta.dirname, path), "utf8");
const tokens = read("../../brand/tokens.css");
const styles = read("styles.css");
const sheets = globSync("**/*.css", { cwd: import.meta.dirname }).map((path) => [path, read(path)] as const);

/** Each selector or at-rule that opens a block, with the ones around it. */
function blocks(css: string) {
  const open: string[] = [];
  const found: { head: string; around: string[] }[] = [];
  for (const [, head, end] of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{};]*)([{};])/g)) {
    if (end === "{") {
      found.push({ head: head!.trim(), around: [...open] });
      open.push(head!.trim());
    } else if (end === "}") open.pop();
  }
  return found;
}

test.each(sheets)("%s has hover only for a mouse, so nothing stays on after a touch", (_, css) => {
  const loose = blocks(css).filter(
    ({ head, around }) =>
      head.includes(":hover") &&
      !around.some((rule) => rule.includes("(hover: hover)") && rule.includes("(pointer: fine)")),
  );
  expect(loose.map(({ head }) => head)).toEqual([]);
});

test("every color that changes with the theme changes smoothly", () => {
  const [light, dark] = tokens
    .split('[data-theme="dark"]')
    .map((css) => new Map([...css.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name!, value!])));
  const used = new Set(sheets.flatMap(([, css]) => [...css.matchAll(/var\((--[\w-]+)/g)].map(([, name]) => name!)));
  const changing = [...light!.keys()].filter((name) => used.has(name) && light!.get(name) !== dark!.get(name));
  const fade = /:root\[data-theme-fade\] \{([^}]*)\}/.exec(styles)?.[1] ?? "";

  expect(changing).toContain("--bg");
  expect(changing.filter((name) => !styles.includes(`@property ${name} {`))).toEqual([]);
  expect(changing.filter((name) => !new RegExp(`${name}[,;]`).test(fade))).toEqual([]);
});
