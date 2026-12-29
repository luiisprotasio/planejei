import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

// jsdom has no layout, so this reads the files.
const read = (path: string) =>
  readFileSync(join(import.meta.dirname, path), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const styles = read("styles.css");
const board = read("board/board.css");

/** What a screen of 900 px or more gets: of rules with the same selector, the last one wins. */
function onWideScreen(css: string, selector: string, property: string) {
  const open: string[] = [];
  let value: string | undefined;
  for (const [, text, end] of css.matchAll(/([^{};]*)([{};])/g)) {
    const piece = text!.trim();
    if (end === "{") {
      open.push(piece);
      continue;
    }
    const selectors = open.at(-1)?.split(",").map((each) => each.trim()) ?? [];
    const applies = open.slice(0, -1).every((around) => around === "@media (min-width: 900px)");
    if (applies && selectors.includes(selector) && piece.startsWith(`${property}:`)) {
      value = piece.slice(property.length + 1).trim();
    }
    if (end === "}") open.pop();
  }
  return value;
}

test("on a computer the board and the top of the site use the whole width", () => {
  expect(onWideScreen(board, ".container.plan:has(.board-view)", "max-width")).toBe("none");
  expect(onWideScreen(styles, ".container.header", "max-width")).toBe("none");
  expect(onWideScreen(styles, ".container", "max-width")).toBe("1160px");
});

test("on a computer every column of the board is wider, also the invitation to choose a course", () => {
  expect(onWideScreen(board, ".kol", "width")).toBe("17.5rem");
  expect(onWideScreen(board, ".board .intended-invite", "width")).toBe("17.5rem");
  expect(onWideScreen(board, ".board", "gap")).toBe("56px");
});
