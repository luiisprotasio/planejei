import { fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import areasJson from "../../../data/areas.json";
import { addSubject, createPlan, studentAt } from "../../../shared/plan.ts";
import { recommend } from "../../../shared/recommend.ts";
import type { Areas, Catalog, Plan, Result, Setup } from "../../../shared/types.ts";
import { catalog, profiles } from "../data.ts";
import { App } from "../App.tsx";
import { nameOf } from "../home/facade.ts";
import {
  blocksOf,
  fakeAnimations,
  preferReducedMotion,
  removeFakeAnimations,
  type Call,
} from "../subjects/motionFake.ts";
import { Suggestions } from "./Suggestions.tsx";

// The real function, watched: it must never get an empty list of profiles.
vi.mock("../../../shared/recommend.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../shared/recommend.ts")>();
  return { ...actual, recommend: vi.fn(actual.recommend) };
});

const areas = areasJson as unknown as Areas;
const INVITE = "Escolha uma área para ver sugestões de optativas.";
const REVIEW = "Sugestões em revisão: a classificação por área ainda não foi conferida por alguém do curso.";
const UNPUBLISHED = "Pré-requisito não publicado; confira com o colegiado.";

// The position of real subjects may change, so every expectation comes from the function.
const bcc: Setup = { course: "bcc", version: "2024", pathway: "01", profiles: ["software", "data-ai"], currentPeriod: 4 };
const bmc: Setup = { course: "bmc", version: "2025", pathway: "01-04", profiles: ["math"], currentPeriod: 4 };

const planOf = (setup: Setup, changes: Partial<Plan> = {}) => ({ ...createPlan(catalog, setup), ...changes });

function resultOf(plan: Plan, semester = 0, from: Catalog = catalog): Result {
  return recommend(from, areas, profiles, studentAt(plan, semester));
}

const added = vi.fn();

function Harness({ start, from = catalog }: { start: Plan; from?: Catalog }) {
  const [plan, setPlan] = useState(start);
  return (
    <Suggestions
      catalog={from}
      profiles={profiles}
      plan={plan}
      onAdd={(code, semester) => {
        added(code, semester);
        setPlan(addSubject(from, plan, code, semester));
      }}
    />
  );
}

const show = (plan: Plan, from?: Catalog) => render(<Harness start={plan} from={from} />);

const region = (name: string) => within(screen.getByRole("region", { name }));
function openPlan(plan: Plan) {
  localStorage.setItem("planejei.plan", JSON.stringify(plan));
  location.hash = "#/plano";
  render(<App />);
}

const items = (name: string) => [...screen.getByRole("region", { name }).querySelectorAll<HTMLElement>("li[data-code]")];
const codes = (name: string) => items(name).map((item) => item.dataset.code);
const itemOf = (code: string) => document.querySelector<HTMLElement>(`li[data-code="${code}"]`)!;
const addButton = (code: string) => within(itemOf(code)).getByRole("button", { name: /^Adicionar / });

function showAll(name: string) {
  let more;
  while ((more = region(name).queryByRole("button", { name: /^Ver mais/ }))) fireEvent.click(more);
}

const chooseSemester = (index: number) =>
  fireEvent.change(screen.getByRole("combobox", { name: "Para qual semestre?" }), { target: { value: String(index) } });

beforeEach(() => {
  added.mockClear();
  vi.mocked(recommend).mockClear();
});

describe("lists", () => {
  test("required subjects come apart from the electives, in the order of the function", () => {
    const plan = planOf(bcc);
    const result = resultOf(plan);
    show(plan);
    showAll("Obrigatórias");
    showAll("Optativas");
    expect(codes("Obrigatórias")).toEqual(result.required.map(({ code }) => code));
    expect(codes("Optativas")).toEqual(result.available.map(({ code }) => code));
  });

  test("each elective shows the reasons and the warnings of the function", () => {
    const plan = planOf(bcc);
    const shown = resultOf(plan).available.slice(0, 10);
    show(plan);
    for (const { code, reasons, warnings } of shown) {
      const item = within(itemOf(code));
      expect(item.getByRole("heading", { level: 4 }).textContent).toBe(nameOf(catalog, code));
      for (const text of [...reasons, ...warnings]) expect(item.getByText(text)).toBeTruthy();
    }
  });

  test("an elective for both areas says so, once", () => {
    const plan = planOf(bcc);
    const both = resultOf(plan).available.find(({ matches }) => matches.length === 2)!;
    expect(both).toBeTruthy();
    show(plan);
    showAll("Optativas");
    expect(within(itemOf(both.code)).getAllByText(/Serve para as duas/)).toHaveLength(1);
  });

  test("choosing the semester changes the list", () => {
    const base = planOf(bcc);
    const later = resultOf(base).required.find(({ period, missing }) => period > 4 && missing.length > 0)!;
    const plan = { ...base, semesters: [later.missing, []] };
    expect(resultOf(plan, 1).required.find(({ code }) => code === later.code)!.missing).toEqual([]);
    show(plan);
    showAll("Obrigatórias");
    expect(within(itemOf(later.code)).getByText(/^Falta cursar .+ antes\.$/)).toBeTruthy();

    chooseSemester(1);
    showAll("Obrigatórias");
    expect(within(itemOf(later.code)).queryByText(/^Falta cursar/)).toBeNull();
    expect(addButton(later.code).getAttribute("aria-label")).toBe(`Adicionar ${nameOf(catalog, later.code)} ao 5º período`);
  });

  test("a required subject with unpublished prerequisites is not shown as free of them", () => {
    const plan = planOf(bcc);
    const { code } = resultOf(plan).required[0]!;
    const from = structuredClone(catalog);
    from.courses
      .find(({ id }) => id === "bcc")!
      .versions.find(({ id }) => id === "2024")!
      .pathways.find(({ id }) => id === "01")!.subjects[code]!.prerequisites = null;
    show(plan, from);
    expect(within(itemOf(code)).getByText(UNPUBLISHED)).toBeTruthy();
  });

  test("blocked electives are folded away, with what is missing", () => {
    const plan = planOf(bmc);
    const { blocked } = resultOf(plan);
    expect(blocked.length).toBeGreaterThan(0);
    show(plan);
    const summary = screen.getByText(`Ainda trancadas (${blocked.length})`);
    expect(summary.closest("details")!.open).toBe(false);
    showAll("Ainda trancadas");
    expect(codes("Ainda trancadas")).toEqual(blocked.map(({ code }) => code));
    const item = within(itemOf(blocked[0]!.code));
    const missing = blocked[0]!.missing.map((code) => nameOf(catalog, code));
    expect(item.getByText(`Falta cursar ${new Intl.ListFormat("pt-BR").format(missing)} antes.`)).toBeTruthy();
    expect(item.queryByRole("button")).toBeNull();
    for (const code of codes("Optativas")) expect(blocked.map((other) => other.code)).not.toContain(code);
  });

  test("a subject of topics shows a few themes and how many there are", () => {
    const plan = planOf(bcc);
    const many = resultOf(plan).available.find(({ topics }) => topics.length > 10)!;
    show(plan);
    showAll("Optativas");
    const item = within(itemOf(many.code));
    expect(item.getByText(/^\d+ temas de semestres anteriores combinam\. O tema muda a cada semestre\./)).toBeTruthy();
    expect(item.getAllByRole("listitem").filter((li) => li.closest(".suggestions-topics"))).toHaveLength(3);
  });
});

describe("ten at a time", () => {
  test("shows ten, then ten more, with the keyboard on the first new one", () => {
    const plan = planOf(bcc);
    const { available } = resultOf(plan);
    show(plan);
    expect(items("Optativas")).toHaveLength(10);
    fireEvent.click(region("Optativas").getByRole("button", { name: /^Ver mais/ }));
    expect(items("Optativas")).toHaveLength(20);
    expect(document.activeElement).toBe(itemOf(available[10]!.code));
    showAll("Optativas");
    expect(items("Optativas")).toHaveLength(available.length);
  });

  test("another semester starts again from ten", () => {
    show(planOf(bcc, { semesters: [[], []] }));
    fireEvent.click(region("Optativas").getByRole("button", { name: /^Ver mais/ }));
    chooseSemester(1);
    expect(items("Optativas")).toHaveLength(10);
  });
});

describe("adding", () => {
  test("puts the subject in the chosen semester, takes it out and keeps the keyboard in place", () => {
    const plan = planOf(bcc, { semesters: [[], []] });
    const { available } = resultOf(plan, 1);
    show(plan);
    chooseSemester(1);
    fireEvent.click(addButton(available[1]!.code));
    expect(added).toHaveBeenCalledWith(available[1]!.code, 1);
    expect(codes("Optativas")).not.toContain(available[1]!.code);
    expect(document.activeElement).toBe(addButton(codes("Optativas")[1]!));
  });

  test("also a required subject", () => {
    const plan = planOf(bcc);
    const { required } = resultOf(plan);
    show(plan);
    fireEvent.click(addButton(required[0]!.code));
    expect(added).toHaveBeenCalledWith(required[0]!.code, 0);
    expect(codes("Obrigatórias")).not.toContain(required[0]!.code);
    expect(document.activeElement).toBe(addButton(required[1]!.code));
  });

  test("after the last one the keyboard goes back, and with none left to the title", () => {
    const base = planOf(bcc);
    const [first, second, ...rest] = resultOf(base).required.map(({ code }) => code);
    show({ ...base, semesters: [rest] });
    fireEvent.click(addButton(second!));
    expect(document.activeElement).toBe(addButton(first!));
    fireEvent.click(addButton(first!));
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 3, name: "Obrigatórias" }));
    expect(screen.getByText("Nenhuma obrigatória por colocar neste semestre.")).toBeTruthy();
  });

  test("in the plan, the subject goes to the semester, is announced and the keyboard stays", () => {
    const plan = planOf(bcc);
    const [first, second] = resultOf(plan).available;
    openPlan(plan);
    fireEvent.click(addButton(first!.code));
    expect(JSON.parse(localStorage.getItem("planejei.plan")!).semesters).toEqual([[first!.code]]);
    expect(document.querySelector("[data-announcer]")!.textContent).toContain(
      `Adicionada ao 4º período: ${nameOf(catalog, first!.code)}.`,
    );
    expect(document.activeElement).toBe(addButton(second!.code));

    const name = nameOf(catalog, first!.code);
    expect(screen.getByRole("combobox", { name: `Semestre de ${name}` })).toBeTruthy();
    expect(codes("Optativas")).not.toContain(first!.code);
    expect(screen.getByRole("region", { name: "Sugestões" }).querySelector(".primary")).toBeNull();

    // Taken out of the semester, it is suggested again.
    fireEvent.click(screen.getByRole("button", { name: `Remover ${name}` }));
    expect(codes("Optativas")).toContain(first!.code);
  });
});

describe("without an area", () => {
  test.each([[[]], [["gone"]]])("%j shows the required subjects and an invitation", (chosen) => {
    const plan = planOf(bcc, { profiles: chosen });
    show(plan);
    expect(screen.getByText(INVITE)).toBeTruthy();
    expect(items("Obrigatórias").length).toBeGreaterThan(0);
    expect(screen.queryByRole("region", { name: "Optativas" })).toBeNull();
    expect(screen.queryByText(REVIEW)).toBeNull();
    expect(document.querySelector(".suggestions-scene")).toBeNull();
    for (const [, , , student] of vi.mocked(recommend).mock.calls) expect(student.profiles.length).toBeGreaterThan(0);
  });
});

describe("classification under review", () => {
  const all = [...Object.values(areas.subjects), ...Object.values(areas.topics)].filter((value) => value !== null);
  const before = all.map(({ reviewed }) => reviewed);
  afterEach(() => all.forEach((value, index) => (value.reviewed = before[index]!)));

  test("warns while some suggestion was not reviewed", () => {
    all.forEach((value) => (value.reviewed = false));
    show(planOf(bcc));
    expect(screen.getByText(REVIEW)).toBeTruthy();
  });

  test("does not warn when all were reviewed", () => {
    all.forEach((value) => (value.reviewed = true));
    show(planOf(bcc));
    expect(screen.queryByText(REVIEW)).toBeNull();
  });
});

describe("mascot", () => {
  const css = readFileSync(join(import.meta.dirname, "suggestions.css"), "utf8");
  let style: HTMLStyleElement;
  beforeEach(() => {
    style = document.head.appendChild(document.createElement("style"));
    style.textContent = css;
  });
  afterEach(() => style.remove());

  const page = (other: boolean) => (
    <section className="plan">
      {other && <img alt="" />}
      <Harness start={planOf(bcc)} />
    </section>
  );
  const scene = () => document.querySelector<HTMLElement>(".suggestions-scene")!;

  test("appears next to the suggestions, without being an image of the page", () => {
    render(page(false));
    expect(scene().getAttribute("aria-hidden")).toBe("true");
    expect(getComputedStyle(scene()).display).not.toBe("none");
    expect(document.querySelector("img")).toBeNull();
  });

  test("gives way to another scene of the plan", () => {
    render(page(true));
    expect(getComputedStyle(scene()).display).toBe("none");
  });

  test("gives way to the padlock of the semesters, as soon as it shows up", () => {
    const base = planOf(bcc);
    const locked = resultOf(base).required.find(({ missing }) => missing.length > 0)!;
    openPlan(base);
    expect(getComputedStyle(scene()).display).not.toBe("none");
    showAll("Obrigatórias");
    fireEvent.click(addButton(locked.code));
    expect(document.querySelector('img[src*="no-pre-requisito"]')).toBeTruthy();
    expect(getComputedStyle(scene()).display).toBe("none");
  });

  test("has the recommendation scene for both themes", () => {
    expect(css).toMatch(/\.suggestions-scene\s*\{[^}]*no-recomendacao-light\.svg/);
    expect(css).toMatch(/\[data-theme="dark"\] \.suggestions-scene\s*\{[^}]*no-recomendacao-dark\.svg/);
  });
});

describe("motion", () => {
  let calls: Call[];
  beforeEach(() => {
    calls = fakeAnimations();
    // jsdom has no layout: the items of each list stand one under the other.
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const index = this.matches("li[data-code]") ? [...this.parentElement!.children].indexOf(this) : 0;
      return { left: 0, top: index * 100, width: 300, height: 90 } as DOMRect;
    });
  });
  afterEach(removeFakeAnimations);

  const ghosts = () => [...document.querySelectorAll<HTMLElement>(".suggestions-ghost")];
  const slides = () => calls.filter(({ keyframes }) => keyframes[0]!.translate !== undefined);
  const total = ({ options }: Call) => Number(options.delay ?? 0) + Number(options.duration);
  const saved = () => JSON.parse(localStorage.getItem("planejei.plan")!).semesters;

  test("opening the suggestions animates nothing", () => {
    show(planOf(bcc));
    expect(calls).toEqual([]);
  });

  test("an accepted suggestion shows a check and leaves, and the ones below slide up within 300 ms", () => {
    const plan = planOf(bcc);
    const [first, second, third] = resultOf(plan).available;
    show(plan);
    const below = itemOf(third!.code);
    fireEvent.click(addButton(second!.code));

    // The plan and the keyboard do not wait for the motion.
    expect(added).toHaveBeenCalledWith(second!.code, 0);
    expect(itemOf(second!.code)).toBeNull();
    expect(document.activeElement).toBe(addButton(third!.code));

    const [ghost] = ghosts();
    expect(ghost!.textContent).toContain(nameOf(catalog, second!.code));
    expect(ghost!.querySelector("button[data-done]")).toBeTruthy();
    expect(ghost!.closest("[aria-hidden='true'][inert]")).toBeTruthy();
    expect(ghost!.querySelector("[data-add]")).toBeNull();

    const moved = slides().find(({ target }) => target === below)!;
    expect(moved.keyframes).toEqual([{ translate: "0px 100px" }, { translate: "0px 0px" }]);
    expect(moved.options).toMatchObject({ duration: 220, delay: 80, fill: "backwards" });
    expect(slides().map(({ target }) => target)).not.toContain(itemOf(first!.code));
    for (const call of calls) expect(total(call)).toBeLessThanOrEqual(300);

    calls.find(({ target }) => target === ghost)!.animation.onfinish!();
    expect(ghosts()).toEqual([]);
  });

  test("in two columns, what goes to the row above fades in there instead of crossing the others", () => {
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (this: Element) {
      const index = this.matches("li[data-code]") ? [...this.parentElement!.children].indexOf(this) : 0;
      return { left: (index % 2) * 320, top: Math.floor(index / 2) * 100, width: 300, height: 90 } as DOMRect;
    });
    const plan = planOf(bcc);
    const [first, second, third] = resultOf(plan).available;
    show(plan);
    const beside = itemOf(second!.code);
    const below = itemOf(third!.code);
    fireEvent.click(addButton(first!.code));

    const call = (element: Element) => calls.find(({ target }) => target === element)!;
    // To the left, in the same row: slides.
    expect(call(beside).keyframes).toEqual([{ translate: "320px 0px" }, { translate: "0px 0px" }]);
    // To the right, so up a row: appears in the new place, with the same timing.
    expect(call(below).keyframes).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    expect(call(below).options).toMatchObject({ duration: 220, delay: 80, fill: "backwards" });
  });

  test("two accepted in a row, fast, are both in the plan", () => {
    const plan = planOf(bcc);
    const [first, second, third] = resultOf(plan).available;
    openPlan(plan);
    fireEvent.click(addButton(first!.code));
    const running = slides();
    // Nothing of the first one has ended.
    fireEvent.click(addButton(second!.code));
    expect(saved()).toEqual([[first!.code, second!.code]]);
    expect(document.activeElement).toBe(addButton(third!.code));
    expect(running.length).toBeGreaterThan(0);
    for (const { animation } of running) expect(animation.cancel).toHaveBeenCalled();
  });

  test("another semester brings the first six in one after the other", () => {
    show(planOf(bcc, { semesters: [[], []] }));
    chooseSemester(1);
    const first = [...document.querySelectorAll("[data-list] li[data-code]")].slice(0, 6);
    expect(calls.map(({ target }) => target)).toEqual(first);
    expect(calls.map(({ options }) => options.delay)).toEqual([0, 30, 60, 90, 120, 150]);
    expect(calls[0]!.options).toMatchObject({ duration: 220, fill: "backwards" });
    expect(calls[0]!.keyframes).toEqual([{ opacity: 0, translate: "0 8px" }, { opacity: 1, translate: "0 0" }]);
  });

  test("another semester right after does not add to the motion of the one before", () => {
    show(planOf(bcc, { semesters: [[], []] }));
    chooseSemester(1);
    const first = [...calls];
    expect(first).toHaveLength(6);
    chooseSemester(0);
    for (const { animation } of first) expect(animation.cancel).toHaveBeenCalled();
    for (const { animation } of calls.slice(first.length)) expect(animation.cancel).not.toHaveBeenCalled();
  });

  test("with reduced motion nothing slides, and the subject is added the same", () => {
    preferReducedMotion();
    const plan = planOf(bcc, { semesters: [[], []] });
    const { available } = resultOf(plan);
    show(plan);
    fireEvent.click(addButton(available[0]!.code));
    expect(added).toHaveBeenCalledWith(available[0]!.code, 0);
    expect(document.activeElement).toBe(addButton(available[1]!.code));
    expect(calls).toEqual([]);
    expect(ghosts()).toEqual([]);

    chooseSemester(1);
    expect(calls).toHaveLength(6);
    for (const { keyframes } of calls) expect(keyframes).toEqual([{ opacity: 0 }, { opacity: 1 }]);
  });

  const css = readFileSync(join(import.meta.dirname, "suggestions.css"), "utf8");

  test("the blocked ones open and close like a subject", () => {
    const moving = blocksOf(css, "@media (prefers-reduced-motion: no-preference)").join("");
    expect(moving).toMatch(/\.suggestions-blocked::details-content\s*\{[^}]*height var\(--base\)/);
    expect(css.match(/height var\(/g)).toHaveLength(moving.match(/height var\(/g)!.length);
    expect(css).toMatch(/\.suggestions-blocked::details-content\s*\{[^}]*opacity var\(--base\)/);
    expect(css).not.toMatch(/[\d.]m?s\b/);
  });
});
