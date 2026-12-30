import { describe, expect, test } from "vitest";
import type { Plan } from "../../../shared/types.ts";
import { emptyStack, left, pushed, undoableId, undone, type Note, type Stack } from "./Undo.tsx";

/** A plan here is only the list of changes made to it, in order. */
type Fake = { changes: number[] };
const plan = (changes: number[]) => ({ changes }) as unknown as Plan;
const changesOf = (value: Plan) => (value as unknown as Fake).changes;

const texts = (stack: Stack) => stack.notes.map(({ text }) => text);
const push = (stack: Stack, text: string, before?: number[], max = 3) =>
  pushed(stack, text, before && plan(before), undefined, max);
const top = (stack: Stack) => stack.notes.at(-1)!;
const three = () => push(push(push(emptyStack, "um", []), "dois", [1]), "três", [1, 2]);

describe("the order of Desfazer", () => {
  test("only the newest change can be undone, and undoing it passes the turn to the one before", () => {
    let stack = three();
    expect(texts(stack)).toEqual(["um", "dois", "três"]);
    expect(undoableId(stack.notes)).toBe(top(stack).id);

    stack = undone(stack, top(stack).id);
    expect(texts(stack)).toEqual(["um", "dois"]);
    expect(undoableId(stack.notes)).toBe(top(stack).id);
    expect(stack.heard.text).toBe("Desfeito.");
  });

  test("the one that gets the button has at least 8 s again", () => {
    const stack = three();
    stack.notes[1]!.clock.remaining = 500;
    const next = undone(stack, top(stack).id);
    expect(next.notes[1]!.clock.remaining).toBe(8000);
    expect(next.notes[1]!.clock).not.toBe(stack.notes[1]!.clock);
  });

  test("the last undo leaves only the notice that it was undone", () => {
    let stack = three();
    for (let step = 0; step < 3; step++) stack = undone(stack, undoableId(stack.notes)!);
    expect(texts(stack)).toEqual(["Desfeito."]);
    expect(undoableId(stack.notes)).toBeUndefined();
  });

  test("a note that is not the newest change cannot be undone", () => {
    const stack = three();
    expect(undone(stack, stack.notes[0]!.id)).toBe(stack);
  });

  test("the newest leaving accepts its change, so the others lose Desfazer", () => {
    const stack = three();
    const next = left(stack, top(stack).id);
    expect(texts(next)).toEqual(["um", "dois"]);
    expect(undoableId(next.notes)).toBeUndefined();
  });

  test("one in the middle leaving takes Desfazer only from the older ones", () => {
    const stack = three();
    const next = left(stack, stack.notes[1]!.id);
    expect(next.notes.map(({ before }) => before !== undefined)).toEqual([false, true]);
  });

  test("a message that changed nothing does not take Desfazer from anyone", () => {
    const stack = push(three(), "O máximo é de 4 períodos.");
    expect(undoableId(stack.notes)).toBe(stack.notes.at(-2)!.id);
    expect(undoableId(left(stack, top(stack).id).notes)).toBe(stack.notes.at(-2)!.id);
  });

  test("past the limit the oldest leaves", () => {
    const stack = push(three(), "quatro", [1, 2, 3]);
    expect(texts(stack)).toEqual(["dois", "três", "quatro"]);
  });

  test("the same phrase again renews the notice, and its Desfazer goes back before both", () => {
    let stack = push(push(emptyStack, "um", []), "igual", [1]);
    const id = top(stack).id;
    stack = push(stack, "igual", [1, 2]);
    expect(texts(stack)).toEqual(["um", "igual"]);
    expect(top(stack).id).toBe(id);
    expect(changesOf(top(stack).before!)).toEqual([1]);
    expect(stack.heard.id).toBeGreaterThan(id);
  });

  test("a phrase that already lost Desfazer is not renewed with its old plan", () => {
    let stack = push(push(emptyStack, "igual", []), "outra", [1]);
    stack = left(stack, top(stack).id);
    stack = push(stack, "igual", [1, 2]);
    expect(texts(stack)).toEqual(["igual", "igual"]);
    expect(changesOf(top(stack).before!)).toEqual([1, 2]);
  });
});

// Mulberry32: the same seed gives the same sequence, so a failure can be run again.
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

describe("random sequences of change, undo, close and expire", () => {
  test.each([2, 3])("no Desfazer erases a later change, with up to %i notices", (max) => {
    for (let seed = 1; seed <= 500; seed++) {
      const next = random(seed * max);
      let stack = emptyStack;
      let changes: number[] = [];
      let last = 0;
      /** The changes that each notice on the screen stands for. */
      const behind = new Map<number, number[]>();

      for (let step = 0; step < 60; step++) {
        const roll = next();
        const context = `seed ${seed}, step ${step}`;
        if (roll < 0.4) {
          // Few phrases, so that the same one comes twice in a row.
          const change = ++last;
          const before = changes;
          changes = [...changes, change];
          stack = pushed(stack, `frase ${Math.floor(next() * 4)}`, plan(before), undefined, max);
          const id = top(stack).id;
          behind.set(id, [...(behind.get(id) ?? []), change]);
        } else if (roll < 0.45) {
          stack = pushed(stack, "Só um recado.", undefined, undefined, max);
        } else if (roll < 0.75) {
          const id = undoableId(stack.notes);
          if (id === undefined) continue;
          const restored = changesOf(stack.notes.find((note) => note.id === id)!.before!);
          // What goes away is exactly what this notice told, and nothing made after it stays behind.
          expect(restored, context).toEqual(changes.slice(0, restored.length));
          expect(changes.slice(restored.length), context).toEqual(behind.get(id));
          stack = undone(stack, id);
          changes = restored;
        } else if (stack.notes.length > 0) {
          // Any notice may be closed, or run out of its own time.
          stack = left(stack, stack.notes[Math.floor(next() * stack.notes.length)]!.id);
        }

        expect(stack.notes.length, context).toBeLessThanOrEqual(max);
        const withButton = undoableId(stack.notes);
        expect(stack.notes.findLast((note: Note) => note.before)?.id, context).toBe(withButton);
      }
    }
  });
});
