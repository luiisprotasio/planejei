import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, test } from "vitest";

const styles = readFileSync(join(import.meta.dirname, "styles.css"), "utf8");
const [, source = ""] = styles.match(/@font-face \{[^}]*src:\s*url\("([^"]+)"\)\s*format\("woff2"\)/) ?? [];
const file = join(import.meta.dirname, source);

// The TTF of the brand kit was 1 MB, the heaviest file of the site.
test("the site loads a light WOFF2", () => {
  expect(source).toMatch(/\.woff2$/);
  expect(readFileSync(file).subarray(0, 4).toString()).toBe("wOF2");
  expect(statSync(file).size).toBeLessThan(250_000);
});

// Ubuntu Font Licence: a converted copy carries the licence and another name.
test("the converted font is renamed and keeps the licence beside it", () => {
  expect(source).toContain("UbuntuSans-derivative-Planejei");
  expect(existsSync(join(dirname(file), "LICENCA.txt"))).toBe(true);
});
