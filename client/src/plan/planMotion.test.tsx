import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createPlan } from "../../../shared/plan.ts";
import type { Plan } from "../../../shared/types.ts";
import { App } from "../App.tsx";
import { catalog } from "../data.ts";
import { blocksOf, fakeAnimations, preferReducedMotion, removeFakeAnimations, type Call } from "../subjects/motionFake.ts";

// The suggestions move by themselves and have their own tests.
vi.mock("./Suggestions.tsx", () => ({ Suggestions: () => null }));

const KEY = "planejei.plan";
const plan = createPlan(catalog, { course: "bsi", version: "2024", pathway: "01", profiles: [], currentPeriod: 4 });
const saved = () => JSON.parse(localStorage.getItem(KEY)!) as Plan;
const TOP = 60;
const ROW = 100;
const GAP = 40;

let calls: Call[];

/** One column: each semester is under the other, and each subject adds a row. */
function place(this: Element) {
  const rows = (panel: Element) => (panel as HTMLDetailsElement).open ? panel.querySelectorAll("[data-code]").length : 0;
  const panel = this.closest(".semester");
  if (!panel) return { left: 0, top: 0, bottom: 0 } as DOMRect;
  const panels = [...panel.parentElement!.children];
  let top = panels.slice(0, panels.indexOf(panel)).reduce((sum, other) => sum + TOP + rows(other) * ROW + GAP, 0);
  if (this.matches("[data-code]")) top += TOP + [...panel.querySelectorAll("[data-code]")].indexOf(this) * ROW;
  else if (this !== panel) top += TOP + rows(panel) * ROW;
  return { left: 0, top, bottom: top + ROW } as DOMRect;
}

beforeEach(() => {
  calls = fakeAnimations();
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(place);
});
afterEach(removeFakeAnimations);

function open(changes: Partial<Plan> = {}) {
  localStorage.setItem(KEY, JSON.stringify({ ...plan, ...changes }));
  location.hash = "#/plano";
  return render(<App />);
}

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const panels = () => [...document.querySelectorAll<HTMLElement>(".semester")];
const row = (code: string) => document.querySelector<HTMLElement>(`[data-code="${code}"]`)!;
const of = (element: Element | null) => calls.filter(({ target }) => target === element);
const moves = ({ keyframes }: Call) => keyframes.some((frame) => "translate" in frame || "scale" in frame);
const slideOf = (element: Element | null) => of(element).find(({ keyframes }) => keyframes[0]!.translate !== undefined);
const total = ({ options }: Call) => Number(options.delay ?? 0) + Number(options.duration);
const add = (period: number, code: string) => {
  fireEvent.click(button(`Adicionar matéria ao ${period}º período`));
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: code } });
  fireEvent.click(button(new RegExp(code)));
};
const move = (code: string, to: number) =>
  fireEvent.change(within(row(code)).getByRole("combobox"), { target: { value: String(to) } });
const remove = (code: string) => fireEvent.click(within(row(code)).getByRole("button", { name: /^Remover/ }));

test("opening a plan animates nothing, not even a finished one", () => {
  open({ semesters: [["DCC006", "DCC206"], ["CAD163"]] });
  expect(calls).toEqual([]);
});

describe("subjects", () => {
  test("a new one fades in and grows, after the plan is saved", () => {
    open();
    const atSave: number[] = [];
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => void atSave.push(calls.length));
    add(4, "DCC006");
    expect(atSave).toEqual([0]);
    const [call] = of(row("DCC006"));
    expect(call!.keyframes).toEqual([{ opacity: 0, scale: 0.97 }, { opacity: 1, scale: 1 }]);
    expect(call!.options.duration).toBe(220);
  });

  test("the saved plan and the focus are ready with every animation still running", () => {
    open({ semesters: [["DCC006", "DCC206"], []] });
    move("DCC006", 1);
    expect(saved().semesters).toEqual([["DCC206"], ["DCC006"]]);
    expect(document.activeElement).toBe(within(row("DCC006")).getByRole("combobox"));
    expect(calls.length).toBeGreaterThan(0);
  });

  test("a moved one slides from the old semester to the new one, over the others", () => {
    open({ semesters: [["DCC006", "DCC206"], ["CAD163"]] });
    move("DCC006", 1);
    // From 60 to 360, in a semester that comes from 100 below.
    const panel = slideOf(panels()[1]!)!;
    const subject = slideOf(row("DCC006"))!;
    expect(panel.keyframes[0]!.translate).toBe("0px 100px");
    expect(subject.keyframes[0]!.translate).toBe("0px -400px");
    expect(subject.keyframes[0]!.zIndex).toBe(1);
    expect(subject.options).toEqual(panel.options);
    expect(total(subject)).toBeLessThanOrEqual(300);
    // The one that stayed goes up to the free place.
    expect(slideOf(row("DCC206"))!.keyframes[0]!.translate).toBe("0px 100px");
  });

  test("a long way is at most one screen", () => {
    const semesters = Array.from({ length: 12 }, () => ["DCC049", "DCC049"]);
    semesters[0] = ["DCC006"];
    open({ semesters });
    move("DCC006", 11);
    expect(slideOf(row("DCC006"))!.keyframes[0]!.translate).toBe(`0px ${-innerHeight}px`);
  });

  test("a removed one leaves at once and the ones below take its place", () => {
    open({ semesters: [["DCC006", "DCC206"], ["CAD163"]] });
    remove("DCC006");
    expect(row("DCC006")).toBeNull();
    expect(slideOf(row("DCC206"))!.keyframes[0]!.translate).toBe("0px 100px");
    expect(slideOf(panels()[1]!)!.keyframes[0]!.translate).toBe("0px 100px");
    // Goes along with its semester.
    expect(of(row("CAD163"))).toEqual([]);
  });

  test("only the right one of the repeated topics slides", () => {
    open({ semesters: [["DCC049"], ["DCC049"], []] });
    fireEvent.change(within(panels()[0]!).getByRole("combobox"), { target: { value: "2" } });
    expect(of(panels()[1]!.querySelector("[data-code]"))).toEqual([]);
    expect(slideOf(panels()[2]!.querySelector("[data-code]"))).toBeTruthy();
  });

  test("a change in the middle of another cancels it and ends in the right place", () => {
    open({ semesters: [["DCC006", "DCC206", "CAD163"], [], []] });
    move("DCC006", 1);
    const first = [...calls];
    move("DCC006", 2);
    expect(first.filter(moves).every(({ animation }) => animation.cancel.mock.calls.length === 1)).toBe(true);
    remove("DCC206");
    move("CAD163", 2);
    remove("DCC006");
    expect(saved().semesters).toEqual([[], [], ["CAD163"]]);
    expect([...document.querySelectorAll("[data-code]")]).toEqual([...panels()[2]!.querySelectorAll("[data-code]")]);
  });

  test("the list is not measured when it did not change", async () => {
    open({ semesters: [["DCC049"]] });
    fireEvent.click(screen.getByRole("heading", { level: 2, name: "Já cursei" }));
    const box = await screen.findByRole("checkbox", { name: /CAD163/ });
    vi.mocked(Element.prototype.getBoundingClientRect).mockClear();
    fireEvent.click(box);
    expect(Element.prototype.getBoundingClientRect).not.toHaveBeenCalled();
  });
});

describe("when the motion fails", () => {
  const broken = () => {
    throw new Error("no motion");
  };
  const expectMoved = () => {
    expect(saved().semesters).toEqual([["DCC206"], ["DCC006"]]);
    expect(panels()[1]!.contains(row("DCC006"))).toBe(true);
    expect(document.activeElement).toBe(within(row("DCC006")).getByRole("combobox"));
  };
  const expectRemoved = () => {
    expect(saved().semesters).toEqual([["DCC206"], []]);
    expect(row("DCC006")).toBeNull();
    expect(document.activeElement).toBe(panels()[1]!.querySelector("summary"));
  };
  beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));

  test("measuring: the plan is saved, the screen changes and the focus moves", () => {
    open({ semesters: [["DCC006", "DCC206"], []] });
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(broken);
    move("DCC006", 1);
    expectMoved();
    remove("DCC006");
    expectRemoved();
  });

  test("animating: the plan is saved, the screen changes and the focus moves", () => {
    open({ semesters: [["DCC006", "DCC206"], []] });
    vi.spyOn(Element.prototype, "animate").mockImplementation(broken);
    move("DCC006", 1);
    expectMoved();
    remove("DCC006");
    expectRemoved();
  });

  test("halfway: the next change still cancels what had started", () => {
    open({ semesters: [["DCC006", "DCC206"], []] });
    const works = Element.prototype.animate;
    vi.spyOn(Element.prototype, "animate").mockImplementation(function (this: Element, ...args) {
      return calls.length > 0 ? broken() : works.apply(this, args);
    });
    move("DCC006", 1);
    expectMoved();
    remove("DCC006");
    expect(calls).toHaveLength(1);
    expect(calls[0]!.animation.cancel).toHaveBeenCalledTimes(1);
  });
});

describe("semesters", () => {
  test("a new one fades in and rises", () => {
    open();
    fireEvent.click(button("Adicionar semestre"));
    expect(of(panels()[1]!).map(({ keyframes }) => keyframes)).toEqual([
      [{ opacity: 0, translate: "0 8px" }, { opacity: 1, translate: "0 0" }],
    ]);
  });

  test("the hours fade only where they changed", () => {
    open({ semesters: [["DCC006"], ["CAD163"]] });
    remove("DCC006");
    const hours = panels().map((panel) => of(panel.querySelector("[data-number]")));
    expect(hours[0]!.map(({ keyframes, options }) => [keyframes, options.duration])).toEqual([
      [[{ opacity: 0 }, { opacity: 1 }], 150],
    ]);
    expect(hours[1]).toEqual([]);
  });

  test("the number of completed subjects also fades", async () => {
    open();
    fireEvent.click(screen.getByRole("heading", { level: 2, name: "Já cursei" }));
    fireEvent.click(await screen.findByRole("checkbox", { name: /CAD163/ }));
    expect(calls.filter(({ target }) => target.matches(".plan-summary [data-number]"))).toHaveLength(1);
  });
});

describe("warnings", () => {
  test("a new one fades in and rises 4px, and the old ones stay still", () => {
    open({ completed: ["DCC114"], semesters: [["DCC006"], ["XYZ999"]] });
    fireEvent.change(within(row("XYZ999")).getByRole("combobox"), { target: { value: "0" } });
    expect(calls.filter(({ target }) => target.matches("[data-code] .warning"))).toEqual([]);
  });

  test("a prerequisite that leaves brings the warning in", () => {
    open({ completed: [], semesters: [["DCC114"], ["DCC006"]] });
    remove("DCC114");
    expect(of(row("DCC006").querySelector(".warning"))[0]!.keyframes).toEqual([
      { opacity: 0, translate: "0 4px" },
      { opacity: 1, translate: "0 0" },
    ]);
  });

  test("changing the intended course fades every new warning at the same time, and nothing slides", () => {
    const core = createPlan(catalog, { course: "computacao", version: "2024", pathway: "01", profiles: [], currentPeriod: 4 });
    const { pathways } = catalog.courses.find(({ id }) => id === "bcc")!.versions.find(({ id }) => id === "2024")!;
    const codes = Object.keys(pathways[0]!.subjects).slice(0, 40);
    open({ ...core, course: "bcc", semesters: [codes.slice(0, 5), codes.slice(5)] });
    fireEvent.change(screen.getByRole("combobox", { name: "Curso pretendido" }), { target: { value: "computacao" } });
    const warnings = calls.filter(({ target }) => target.matches(".semesters .warning"));
    expect(warnings.length).toBeGreaterThan(0);
    expect(warnings.every(({ options }) => !options.delay)).toBe(true);
    expect(calls.filter(moves)).toEqual([]);
  });
});

describe("mascot", () => {
  const bsi = catalog.courses.find(({ id }) => id === "bsi")!.versions.find(({ id }) => id === "2019")!;
  const pathway = bsi.pathways[0]!;
  const everything = Object.keys(pathway.subjects).filter((code) => catalog.subjects[code]!.hours !== null);
  const required = everything.find((code) => pathway.subjects[code]!.period === 1)!;
  const finished = { version: "2019", pathway: "01-01", completed: everything.filter((code) => code !== required), semesters: [[required]] };
  const jumps = () => calls.filter(({ target }) => target.matches(".plan-status img"));

  test("jumps once when the plan gets finished, and not again for the theme or on reload", () => {
    const { unmount } = open({ ...finished, semesters: [[]] });
    expect(document.querySelector(".plan-status")).toBeNull();
    add(4, required);
    expect(jumps()).toHaveLength(1);
    // Up and back.
    const { duration, iterations, direction } = jumps()[0]!.options;
    expect([iterations, direction]).toEqual([2, "alternate"]);
    expect(Number(duration) * 2).toBeLessThanOrEqual(600);
    fireEvent.click(button("Adicionar semestre"));
    fireEvent.click(button(/^Usar tema/));
    expect(jumps()).toHaveLength(1);
    unmount();
    calls.length = 0;
    render(<App />);
    expect(document.querySelector(".plan-status img")).toBeTruthy();
    expect(jumps()).toEqual([]);
  });

  test("another scene fades in, and the same one stays", () => {
    open({ completed: ["DCC638"], semesters: [["DCC114"], ["DCC006"]] });
    expect(document.querySelector(".plan-status")).toBeNull();
    remove("DCC114");
    const scene = of(document.querySelector(".plan-status"));
    expect(scene.map(({ keyframes, options }) => [keyframes, options.duration])).toEqual([
      [[{ opacity: 0 }, { opacity: 1 }], 220],
    ]);
    expect(jumps()).toEqual([]);
    calls.length = 0;
    fireEvent.click(button("Adicionar semestre"));
    expect(of(document.querySelector(".plan-status"))).toEqual([]);
  });

  test("with reduced motion, nothing slides, grows or jumps", () => {
    preferReducedMotion();
    open({ ...finished, semesters: [[], ["DCC049"]] });
    add(4, required);
    move(required, 1);
    remove(required);
    fireEvent.click(button("Adicionar semestre"));
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.filter(moves)).toEqual([]);
  });
});

describe("style sheet", () => {
  // Vitest imports CSS as empty text, so this reads the file.
  const css = readFileSync(join(import.meta.dirname, "semesters.css"), "utf8");

  test("the height changes only for who accepts motion", () => {
    const motion = blocksOf(css, "@media (prefers-reduced-motion: no-preference)").join();
    expect(motion).toContain("interpolate-size");
    expect(css.split("interpolate-size")).toHaveLength(2);
  });

  test("the checks of a whole period take at most 200 ms", () => {
    expect(css).toContain("--sweep: 200ms");
  });
});

test("marking a whole period draws the checks in turn, and a single one does not wait", async () => {
  open();
  fireEvent.click(screen.getByRole("heading", { level: 2, name: "Já cursei" }));
  const group = await screen.findByRole("group", { name: "4º período" });
  fireEvent.click(within(group).getByRole("checkbox", { name: "Todo o 4º período" }));
  expect(group.hasAttribute("data-sweep")).toBe(true);
  const turns = [...group.querySelectorAll("label")].map((label) => Number(label.style.getPropertyValue("--turn")));
  expect(turns[0]).toBe(0);
  expect(turns.at(-1)).toBe(1);
  expect(turns).toEqual([...turns].sort((a, b) => a - b));
  fireEvent.click(within(group).getByRole("checkbox", { name: /CAD163/ }));
  expect(group.hasAttribute("data-sweep")).toBe(false);
});
