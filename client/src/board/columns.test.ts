import { describe, expect, it } from "vitest";
import { isDone } from "../../../shared/plan.ts";
import { moveSubject } from "./columns.ts";
import { fake, fakePlan } from "./sheetsFake.tsx";

// Columns 0 and 1 are past, 2 is the current one.
describe("moveSubject", () => {
  it("keeps a failed subject not done when moved between past periods", () => {
    const next = moveSubject(fake, fakePlan({ completed: ["MAT001"] }), "DCC001", 0, 1);
    expect(next.past).toEqual([["MAT001"], ["DCC001"]]);
    expect(next.completed).toEqual(["MAT001"]);
  });

  it("keeps a done subject done when moved between past periods", () => {
    const next = moveSubject(fake, fakePlan(), "DCC001", 0, 1);
    expect(isDone(next, "DCC001", 1)).toBe(true);
  });

  it.each([true, false])("keeps the check (%s) when moved between current and future periods", (done) => {
    const plan = fakePlan({ completed: done ? ["DCC005"] : [], past: [[], []], semesters: [["DCC005"], []] });
    const next = moveSubject(fake, plan, "DCC005", 2, 3);
    expect(next.semesters).toEqual([[], ["DCC005"]]);
    expect(isDone(next, "DCC005", 3)).toBe(done);
  });

  it("marks as done what goes to the past", () => {
    const plan = fakePlan({ completed: [], past: [[], []], semesters: [["DCC005"]] });
    expect(moveSubject(fake, plan, "DCC005", 2, 0).completed).toEqual(["DCC005"]);
  });

  it("unmarks what comes from the past", () => {
    const next = moveSubject(fake, fakePlan(), "DCC001", 0, 2);
    expect(next.semesters[0]).toEqual(["DCC001"]);
    expect(next.completed).toEqual(["MAT001"]);
  });

  it("moves the repetition of a topic without unmarking the past one", () => {
    const plan = fakePlan({ completed: ["DCC030"], past: [["DCC030"], []], semesters: [["DCC030"], []] });
    const next = moveSubject(fake, plan, "DCC030", 2, 3);
    expect(next.past).toEqual([["DCC030"], []]);
    expect(next.semesters).toEqual([[], ["DCC030"]]);
    expect(isDone(next, "DCC030", 0)).toBe(true);
    expect(isDone(next, "DCC030", 3)).toBe(false);
  });

  it("keeps a failed topic not done when moved between past periods", () => {
    const plan = fakePlan({ completed: [], past: [["DCC030"], []] });
    expect(moveSubject(fake, plan, "DCC030", 0, 1).completed).toEqual([]);
  });

  it("keeps the check of a topic moved between current and future periods", () => {
    const plan = fakePlan({ completed: ["DCC030"], past: [[], []], semesters: [["DCC030"], []] });
    expect(isDone(moveSubject(fake, plan, "DCC030", 2, 3), "DCC030", 3)).toBe(true);
  });
});

describe("moveSubject to the same column", () => {
  it("returns the plan as it is, without reordering", () => {
    const plan = fakePlan({ semesters: [["DCC002", "DCC005"], []] });
    expect(moveSubject(fake, plan, "DCC002", 2, 2)).toBe(plan);
  });
});
