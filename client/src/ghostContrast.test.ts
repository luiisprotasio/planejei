import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

// jsdom does not mix colors, so this reads the files and does the sum of WCAG.
const read = (path: string) =>
  readFileSync(join(import.meta.dirname, path), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const tokens = read("../../brand/tokens.css");
const rule = read("board/board.css").match(/\n\.kard-ghost \{[^}]*\}/)![0];
const share = Number(rule.match(/color: color-mix\(in srgb, var\(--muted\) (\d+)%, var\(--bg\)\)/)![1]) / 100;

const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const luminance = (color: number[]) =>
  color
    .map((value) => value / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
    .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index]!, 0);

test.each(["light", "dark"])("the pale text of a missing subject can still be read in the %s theme", (theme) => {
  const block = tokens.match(new RegExp(`\\[data-theme="${theme}"\\] \\{[^}]*\\}`))![0];
  const [muted, bg] = ["muted", "bg"].map((name) => channels(block.match(new RegExp(`--${name}: (#\\w{6})`))![1]!));
  const text = muted!.map((value, index) => Math.round(value * share + bg![index]! * (1 - share)));
  const [light, dark] = [luminance(text), luminance(bg!)].sort((a, b) => b - a);
  expect((light! + 0.05) / (dark! + 0.05)).toBeGreaterThanOrEqual(4.5);
});
