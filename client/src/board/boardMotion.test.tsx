import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createPlan } from "../../../shared/plan.ts";
import type { Plan } from "../../../shared/types.ts";
import { App } from "../App.tsx";
import { catalog } from "../data.ts";
import { fakeAnimations, preferReducedMotion, removeFakeAnimations, type Call } from "../subjects/motionFake.ts";

const KEY = "planejei.plan";
const plan = createPlan(catalog, { course: "bsi", version: "2024", pathway: "01", profiles: [], currentPeriod: 4 });
let calls: Call[];

beforeEach(() => {
  calls = fakeAnimations();
});
afterEach(removeFakeAnimations);

function open(changes: Partial<Plan> = {}) {
  localStorage.setItem(KEY, JSON.stringify({ ...plan, ...changes }));
  location.hash = "#/plano";
  return render(<App />);
}

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const card = (code: string) => document.querySelector<HTMLElement>(`[data-subject="${code}"]`)!;
const of = (element: Element | null) => calls.filter(({ target }) => target === element);
const hours = (column: number) => document.querySelector(`[data-column="${column}"] .kol-head [data-number]`);
const nextPeriod = () => {
  fireEvent.click(button("Adicionar"));
  fireEvent.click(button("Próximo período"));
};
const remove = (code: string) => {
  fireEvent.click(card(code));
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Tirar do plano" }));
};
const fade = [{ opacity: 0 }, { opacity: 1 }];

test("opening a plan animates nothing, not even a finished one", () => {
  open({ semesters: [["DCC006", "DCC206"], ["CAD163"]] });
  expect(calls).toEqual([]);
});

test("a new period fades in", () => {
  open();
  nextPeriod();
  expect(of(document.querySelector('[data-column="4"]')).map(({ keyframes }) => keyframes)).toEqual([fade]);
});

test("the hours fade only where they changed", () => {
  open({ semesters: [["DCC006"], ["CAD163"]] });
  remove("DCC006");
  expect(of(hours(3)).map(({ keyframes, options }) => [keyframes, options.duration])).toEqual([[fade, 150]]);
  expect(of(hours(4))).toEqual([]);
});

test("a prerequisite that leaves brings the warning in", () => {
  open({ completed: [], semesters: [["DCC114"], ["DCC006"]] });
  remove("DCC114");
  expect(of(card("DCC006").querySelector(".warning")).map(({ keyframes }) => keyframes)).toEqual([fade]);
});

test("the next change cancels what is still running", () => {
  open({ semesters: [["DCC006"], []] });
  nextPeriod();
  const first = [...calls];
  expect(first.length).toBeGreaterThan(0);
  nextPeriod();
  expect(first.every(({ animation }) => animation.cancel.mock.calls.length === 1)).toBe(true);
});

describe("mascot", () => {
  const version = catalog.courses.find(({ id }) => id === "bsi")!.versions.find(({ id }) => id === "2019")!;
  const entries = Object.entries(version.pathways[0]!.subjects);
  const every = entries.map(([code]) => code);
  const required = entries.find(
    ([code, { period }]) => period === 1 && catalog.subjects[code]!.hours !== null,
  )![0];
  const almost = {
    version: "2019",
    pathway: "01-01",
    completed: every.filter((code) => code !== required),
    semesters: [[required]],
  };
  const jumps = () => calls.filter(({ target }) => target.matches(".plan-status img"));
  const pass = () => {
    fireEvent.click(card(required));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("checkbox", { name: "Já cursei" }));
  };

  test("jumps once when the last required subject is done, and not again on reload", () => {
    const { unmount } = open(almost);
    expect(document.querySelector(".plan-status")).toBeNull();
    pass();
    expect(jumps()).toHaveLength(1);
    const { duration, iterations, direction } = jumps()[0]!.options;
    expect([iterations, direction]).toEqual([2, "alternate"]);
    expect(Number(duration) * 2).toBeLessThanOrEqual(600);
    unmount();
    calls.length = 0;
    render(<App />);
    expect(document.querySelector(".plan-status img")).toBeTruthy();
    expect(jumps()).toEqual([]);
  });

  test("with reduced motion, it only fades", () => {
    preferReducedMotion();
    open(almost);
    pass();
    expect(document.querySelector(".plan-status img")).toBeTruthy();
    expect(jumps()).toEqual([]);
  });
});
