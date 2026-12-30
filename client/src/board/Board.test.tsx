import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createPlan, startPlan, regularPast } from "../../../shared/plan.ts";
import type { Catalog, Plan } from "../../../shared/types.ts";
import { App } from "../App.tsx";
import { catalog, profiles } from "../data.ts";
import { fakeAnimations, preferReducedMotion, removeFakeAnimations } from "../subjects/motionFake.ts";
import { planToCsv } from "../planCsv.ts";
import { Board } from "./Board.tsx";
import { HOLD_MS } from "./hold.ts";
import { fake, fakePlan } from "./sheetsFake.tsx";

const KEY = "planejei.plan";
const setup = { course: "bsi", version: "2024", pathway: "01", profiles: [], currentPeriod: 4 };
/** As the version on the air saved it: no past columns. */
const old = createPlan(catalog, setup);
const saved = () => JSON.parse(localStorage.getItem(KEY)!) as Plan;

/** The page alone, with a small catalog. */
function Page({ start, from = fake, onSave }: { start: Plan; from?: Catalog; onSave?(plan: Plan): void }) {
  const [plan, setPlan] = useState(start);
  return (
    <Board
      catalog={from}
      profiles={profiles}
      theme="light"
      plan={plan}
      onPlanChange={(next) => {
        onSave?.(next);
        setPlan(next);
      }}
    />
  );
}

function show(start: Plan = fakePlan({ semesters: [["DCC002"], []] }), from?: Catalog) {
  const log = { plan: start, saves: 0 };
  render(
    <Page
      start={start}
      from={from}
      onSave={(plan) => {
        log.plan = plan;
        log.saves += 1;
      }}
    />,
  );
  return log;
}

function openApp(plan: object = old) {
  localStorage.setItem(KEY, JSON.stringify(plan));
  location.hash = "#/plano";
  return render(<App />);
}

/** Presses the handle of a period until it can be dragged. The clock is only fake meanwhile. */
function hold(handle: HTMLElement, at: object, ms = HOLD_MS) {
  vi.useFakeTimers();
  try {
    fireEvent.pointerDown(handle, at);
    act(() => vi.advanceTimersByTime(ms));
  } finally {
    vi.useRealTimers();
  }
}

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const absent = (name: string | RegExp) => screen.queryByRole("button", { name }) === null;
const column = (period: number) => screen.getByRole("region", { name: `${period}º período` });
const periods = () => [...document.querySelectorAll("[data-column]")];
const card = (code: string, period?: number) =>
  (period === undefined ? document : column(period)).querySelector<HTMLButtonElement>(`[data-subject="${code}"]`)!;
const codesIn = (period: number) =>
  [...column(period).querySelectorAll<HTMLElement>("[data-subject]")].map((item) => item.dataset.subject);
const announced = () => [...document.querySelectorAll("[data-announcer]")].map((item) => item.textContent).join("");
const summary = (term: string) => screen.getByText(term, { selector: "dt" }).nextElementSibling!.textContent;
const scenes = () => [...document.querySelectorAll("img")].map((img) => img.getAttribute("src"));
const fromMenu = (item: string) => {
  fireEvent.click(button("Adicionar"));
  fireEvent.click(button(item));
};
const undo = () => fireEvent.click(button("Desfazer"));
const sheet = () => screen.getByRole("dialog");
const choosePeriod = (period: number) =>
  fireEvent.change(within(sheet()).getByRole("combobox", { name: "Período" }), { target: { value: String(period - 1) } });

afterEach(removeFakeAnimations);

describe("opening", () => {
  test("a plan saved by the version on the air shows every completed subject and semester, and writes nothing", () => {
    const plan = { ...old, semesters: [["DCC206"], ["DCC042"]] };
    const write = vi.spyOn(Storage.prototype, "setItem");
    openApp(plan);
    // Only the write of the test itself.
    expect(write).toHaveBeenCalledTimes(1);
    // Completed with empty columns up to the minimum of the course, without a notice.
    expect(periods()).toHaveLength(9);
    expect([6, 7, 8, 9].flatMap(codesIn)).toEqual([]);
    expect(screen.queryByText(/Não consegui ler/)).toBeNull();
    const past = [1, 2, 3].flatMap(codesIn);
    expect(past.sort()).toEqual([...old.completed].sort());
    expect(codesIn(4)).toEqual(["DCC206"]);
    expect(codesIn(5)).toEqual(["DCC042"]);
    expect(within(column(4)).getByText("agora")).toBeTruthy();
    expect(summary("Cursadas")).toBe(String(old.completed.length));
    expect(summary("No plano")).toBe("2");
  });

  test("shows name, code, hours, what is done and what is missing", () => {
    show(fakePlan({ semesters: [["DCC003", "DCC004"], []] }));
    expect(card("DCC001").textContent).toContain("Programação");
    expect(card("DCC001").textContent).toContain("DCC001 · 60 h");
    expect(card("DCC001").textContent).toContain("Cursada");
    expect(card("MAT001").textContent).toContain("carga não publicada");
    expect(card("DCC003").textContent).toContain("Falta cursar Estruturas de Dados antes.");
    expect(card("DCC003").textContent).not.toContain("Cursada");
    expect(card("DCC004").textContent).toContain("Pré-requisito não publicado; confira com o colegiado.");
    expect(within(column(3)).getByText("60 h, mais 1 matéria sem carga conhecida")).toBeTruthy();
    expect(summary("Obrigatórias por planejar")).toBe("3");
  });

  test.each(["XYZ999", "constructor", "__proto__"])("%s, out of the catalog, warns and can be taken out", (code) => {
    const log = show(fakePlan({ semesters: [[code], []] }));
    expect(card(code).textContent).toContain("Matéria fora do catálogo atual.");
    fireEvent.click(card(code));
    fireEvent.click(within(sheet()).getByRole("button", { name: "Tirar do plano" }));
    expect(log.plan.semesters).toEqual([[], []]);
  });

  test("a topic done before and planned again is not shown as done twice", () => {
    show(fakePlan({ completed: ["DCC030"], past: [["DCC030"], []], semesters: [["DCC030"], []] }));
    expect(card("DCC030", 1).textContent).toContain("Cursada");
    expect(card("DCC030", 3).textContent).not.toContain("Cursada");
  });

  test("an arrow is dashed exactly when the plan says that the prerequisite is missing", () => {
    // Done in the same column: not missing. Unmarked in the past: missing.
    const paths = () => [...document.querySelectorAll("svg.arrows g path")].map((path) => path.getAttribute("class"));
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(200);
    show(fakePlan({ completed: ["DCC001"], past: [[], []], semesters: [["DCC001", "DCC002"], []] }));
    expect(paths()).toEqual(["link"]);
    document.body.innerHTML = "";
    show(fakePlan({ completed: [], past: [["DCC001"], []], semesters: [["DCC002"], []] }));
    expect(paths()).toEqual(["link late"]);
  });

  test("opens with the current column in sight", () => {
    const scrolled = vi.spyOn(Element.prototype, "scrollLeft", "set");
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(360);
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const at = Number((this as HTMLElement).dataset.column ?? 0) * 250;
      return { left: at, width: this.hasAttribute("data-column") ? 200 : 360 } as DOMRect;
    });
    show();
    expect(scrolled).toHaveBeenLastCalledWith(500 + 200 + 16 - 360);
  });

  test("17 full columns show every card", () => {
    const codes = Object.keys(
      catalog.courses.find(({ id }) => id === "bsi")!.versions.find(({ id }) => id === "2024")!.pathways[0]!.subjects,
    );
    const semesters = Array.from({ length: 17 }, (_, i) =>
      Array.from({ length: 6 }, (_, j) => codes[(i * 6 + j) % codes.length]!),
    );
    show({ ...old, currentPeriod: 1, completed: [], past: [], semesters }, catalog);
    expect(periods()).toHaveLength(17);
    expect(document.querySelectorAll("[data-subject]")).toHaveLength(102);
  });
});

describe("periods", () => {
  test("Período adds an empty column at the end, saves at once, and gets the focus", () => {
    openApp();
    fireEvent.click(button("Adicionar"));
    expect(absent("Período já cursado")).toBe(true);
    expect(absent("Próximo período")).toBe(true);
    fireEvent.click(button("Período"));
    expect(saved().semesters).toHaveLength(old.semesters.length + 1);
    expect(periods()).toHaveLength(10);
    expect(document.activeElement).toBe(button("Adicionar matéria ao 10º período"));
    expect(announced()).toBe("10º período adicionado.");
    undo();
    expect(saved()).toEqual(old);
  });

  test("at the limit of the course, Período says why not", () => {
    const limited = structuredClone(fake);
    limited.courses[0]!.versions[0]!.maxSemesters = 4;
    const log = show(fakePlan(), limited);
    fromMenu("Período");
    expect(log.saves).toBe(0);
    expect(announced()).toBe("O máximo de Ciência da Computação é de 4 períodos. Não dá para acrescentar outro.");
    expect(absent("Desfazer")).toBe(true);
  });

  test("without a published limit, warns and lets add", () => {
    const log = show();
    expect(screen.getByText(/Não encontrei o máximo de semestres/)).toBeTruthy();
    fromMenu("Período");
    expect(log.plan.semesters).toHaveLength(3);
  });

  test("over the limit, warns and loses nothing", () => {
    const limited = structuredClone(fake);
    limited.courses[0]!.versions[0]!.maxSemesters = 3;
    show(fakePlan(), limited);
    expect(screen.getByText(/^O plano vai até o 4º período/)).toBeTruthy();
    expect(periods()).toHaveLength(4);
  });

  test.each([
    ["current", 3, "Tirei o 3º período. Os outros foram renumerados.", { past: [["DCC001", "MAT001"], []], semesters: [["DCC006"]], currentPeriod: 3 }],
    ["last", 4, "Tirei o 4º período.", { past: [["DCC001", "MAT001"], []], semesters: [["DCC002"]], currentPeriod: 3 }],
    ["past", 1, "Tirei o 1º período. Os outros foram renumerados.", { past: [[]], semesters: [["DCC002"], ["DCC006"]], currentPeriod: 2, completed: [] }],
  ])("taking out the %s one, and undoing", (_, period, message, expected) => {
    const start = fakePlan({ semesters: [["DCC002"], ["DCC006"]] });
    const log = show(start);
    fireEvent.click(button(`Tirar o ${period}º período`));
    expect(log.plan).toMatchObject(expected);
    expect(announced()).toContain(message);
    expect(document.activeElement).toBe(button("Desfazer"));
    undo();
    expect(log.plan).toEqual(start);
    expect(announced()).toBe("Desfeito.");
    expect(document.activeElement).toBe(button(`Adicionar matéria ao ${period}º período`));
  });

  test("the only period cannot be taken out, only emptied, and undoing brings it back", () => {
    const start = fakePlan({ currentPeriod: 1, completed: [], past: [], semesters: [["DCC001"]] });
    const log = show(start);
    expect(absent("Tirar o 1º período")).toBe(true);
    // A single column has nowhere to move.
    fireEvent.click(button("Opções do 1º período"));
    expect(absent("Mover para antes")).toBe(true);
    expect(absent("Excluir período")).toBe(true);
    fireEvent.click(button("Esvaziar período"));
    expect(log.plan.semesters).toEqual([[]]);
    expect(announced()).toBe("As matérias do 1º período saíram do plano.");
    expect(document.activeElement).toBe(button("Desfazer"));
    // Nothing left to do with it.
    expect(absent("Opções do 1º período")).toBe(true);
    undo();
    expect(log.plan).toEqual(start);
  });
});

describe("subjects", () => {
  test("a card opens its window, stays marked, and moving it takes the focus along", () => {
    const log = show();
    card("DCC002").focus();
    fireEvent.click(card("DCC002"));
    expect(card("DCC002").classList).toContain("sel");
    choosePeriod(4);
    expect(log.plan.semesters).toEqual([[], ["DCC002"]]);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(card("DCC002"));
    expect(announced()).toBe("Estruturas de Dados foi para o 4º período.");
    undo();
    expect(log.plan.semesters).toEqual([["DCC002"], []]);
    expect(document.activeElement).toBe(card("DCC002", 3));
  });

  test("taking a subject out offers to undo, with the focus there", () => {
    const start = fakePlan({ semesters: [["DCC002"], []] });
    const log = show(start);
    fireEvent.click(card("DCC002"));
    fireEvent.click(within(sheet()).getByRole("button", { name: "Tirar do plano" }));
    expect(log.plan.semesters).toEqual([[], []]);
    expect(document.activeElement).toBe(button("Desfazer"));
    undo();
    expect(log.plan).toEqual(start);
    expect(document.activeElement).toBe(card("DCC002"));
  });

  test("unmarking in the window can be undone inside it", () => {
    const start = fakePlan({ semesters: [["DCC002"], []] });
    const log = show(start);
    fireEvent.click(card("DCC001"));
    fireEvent.click(within(sheet()).getByRole("checkbox", { name: "Já cursei" }));
    expect(log.plan.completed).toEqual(["MAT001"]);
    expect(card("DCC002").textContent).toContain("Falta cursar Programação antes.");
    expect(within(sheet()).getAllByText(/1 aviso novo no plano\./)).not.toHaveLength(0);
    fireEvent.click(within(sheet()).getByRole("button", { name: "Desfazer" }));
    expect(log.plan).toEqual(start);
    expect(sheet()).toBeTruthy();
  });

  test("adding in the window can be undone inside it", () => {
    const start = fakePlan();
    const log = show(start);
    fireEvent.click(button("Adicionar matéria ao 3º período"));
    fireEvent.click(within(sheet()).getByRole("button", { name: "Adicionar Redes" }));
    expect(log.plan.semesters[0]).toEqual(["DCC005"]);
    fireEvent.click(within(sheet()).getByRole("button", { name: "Desfazer" }));
    expect(log.plan).toEqual(start);
    expect(sheet()).toBeTruthy();
  });

  test("the menu adds a subject to a chosen period, and the focus goes back to the button", () => {
    const log = show();
    fromMenu("Matéria");
    choosePeriod(4);
    fireEvent.click(within(sheet()).getByRole("button", { name: "Adicionar Redes" }));
    fireEvent.click(within(sheet()).getByRole("button", { name: "Fechar" }));
    expect(log.plan.semesters[1]).toEqual(["DCC005"]);
    expect(document.activeElement).toBe(button("Adicionar"));
    expect(button("Desfazer")).toBeTruthy();
  });

  test("Escape and a press outside close the menu", () => {
    show();
    fireEvent.click(button("Adicionar"));
    expect(button("Adicionar").getAttribute("aria-expanded")).toBe("true");
    fireEvent.keyDown(button("Matéria"), { key: "Escape" });
    expect(absent("Matéria")).toBe(true);
    expect(document.activeElement).toBe(button("Adicionar"));
    fireEvent.click(button("Adicionar"));
    fireEvent.pointerDown(document.body);
    expect(absent("Matéria")).toBe(true);
  });

  test("Desfazer stays for at least 6 seconds, and longer under the pointer", () => {
    vi.useFakeTimers();
    try {
      show();
      fireEvent.click(button("Tirar o 4º período"));
      act(() => button("Desfazer").blur());
      act(() => vi.advanceTimersByTime(6000));
      expect(button("Desfazer")).toBeTruthy();
      act(() => vi.advanceTimersByTime(10000));
      expect(absent("Desfazer")).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("dragging with the mouse", () => {
  const drag = (from: Element, to: Element, pointerType = "mouse") => {
    document.elementFromPoint = () => to;
    fireEvent.pointerDown(from, { pointerType, button: 0, clientX: 10, clientY: 10, isPrimary: true });
    fireEvent.pointerMove(window, { pointerType, clientX: 90, clientY: 40 });
    fireEvent.pointerUp(window, { pointerType, clientX: 90, clientY: 40 });
    fireEvent.click(from, { detail: 1 });
  };
  afterEach(() => {
    delete (document as Partial<Document>).elementFromPoint;
  });

  test("moves between columns, saves, and does not open the card", () => {
    const log = show();
    drag(card("DCC002"), column(4));
    expect(log.plan.semesters).toEqual([[], ["DCC002"]]);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(announced()).toBe("Estruturas de Dados foi para o 4º período.");
    expect(button("Desfazer")).toBeTruthy();
    expect(document.activeElement).toBe(card("DCC002", 4));
  });

  test("what the mouse passes over on the way does not redraw the card and end the drag", () => {
    show();
    document.elementFromPoint = () => column(4);
    const item = card("DCC002");
    fireEvent.pointerEnter(item, { pointerType: "mouse" });
    fireEvent.pointerDown(item, { pointerType: "mouse", button: 0, clientX: 10, clientY: 10, isPrimary: true });
    // A fast mouse leaves the card, and enters another, before its first move arrives.
    fireEvent.pointerLeave(item, { buttons: 1 });
    fireEvent.pointerEnter(card("DCC001"), { pointerType: "mouse", buttons: 1 });
    fireEvent.pointerMove(window, { pointerType: "mouse", clientX: 90, clientY: 40 });
    expect(item.dataset).toHaveProperty("dragging");
    expect(card("DCC001").classList).not.toContain("path");
    fireEvent.pointerLeave(item);
    fireEvent.pointerEnter(card("DCC001"), { pointerType: "mouse" });
    expect(item.dataset).toHaveProperty("dragging");
    expect(card("DCC001").classList).not.toContain("path");
    fireEvent.pointerUp(window, { pointerType: "mouse", clientX: 90, clientY: 40 });
    expect(codesIn(4)).toEqual(["DCC002"]);
  });

  test("in the same column changes nothing", () => {
    const log = show(fakePlan({ semesters: [["DCC002", "DCC005"], []] }));
    drag(card("DCC002"), column(3));
    expect(log.saves).toBe(0);
  });

  test("a touch does not drag, it scrolls", () => {
    const log = show();
    drag(card("DCC002"), column(4), "touch");
    expect(log.saves).toBe(0);
    expect(sheet()).toBeTruthy();
  });
});

describe("the computing core", () => {
  const core = createPlan(catalog, { ...setup, course: "computacao" });

  test("invites to choose after the last column, and choosing saves at once", () => {
    const start = startPlan(catalog, { ...setup, course: "computacao" }, regularPast(catalog, { ...setup, course: "computacao" }));
    openApp(start);
    const select = screen.getByRole<HTMLSelectElement>("combobox", { name: "Curso pretendido" });
    fireEvent.click(button("Escolher curso pretendido"));
    expect(document.activeElement).toBe(select);
    fireEvent.change(select, { target: { value: "bsi" } });
    expect(saved().course).toBe("bsi");
    expect(saved().semesters.flat().length).toBeGreaterThan(start.semesters.flat().length);
    expect(absent("Escolher curso pretendido")).toBe(true);
    undo();
    expect(saved()).toEqual(start);
  });

  test("an old plan gets the later periods too", () => {
    openApp(core);
    fireEvent.change(screen.getByRole("combobox", { name: "Curso pretendido" }), { target: { value: "bsi" } });
    expect(periods().length).toBeGreaterThan(4);
  });
});

describe("finished plan", () => {
  const version = catalog.courses.find(({ id }) => id === "bsi")!.versions.find(({ id }) => id === "2019")!;
  const entries = Object.entries(version.pathways[0]!.subjects);
  const every = entries.map(([code]) => code);
  const base = { ...old, version: "2019", pathway: "01-01", currentPeriod: 2, past: [[] as string[]] };

  test("shows the scene only when every required subject is done", () => {
    const planned = entries.filter(([, { period }]) => period !== null).map(([code]) => code);
    openApp({ ...base, completed: every.filter((code) => !planned.includes(code)), semesters: [planned] });
    expect(scenes().join()).not.toContain("no-concluido");
    document.body.innerHTML = "";
    openApp({ ...base, completed: every, past: [every], semesters: [[]] });
    expect(scenes().join()).toContain("no-concluido-light");
    expect(screen.getByText("Obrigatórias e optativas distribuídas.")).toBeTruthy();
  });
});

describe("motion", () => {
  test("a moved card slides for at most 480 ms, after the plan is saved, and the arrows come back later", () => {
    const calls = fakeAnimations();
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const at = Number(this.closest<HTMLElement>("[data-column]")?.dataset.column ?? 0) * 250;
      return { left: at, top: 0, bottom: 100, width: 200 } as DOMRect;
    });
    const log = show();
    fireEvent.click(card("DCC002"));
    calls.length = 0;
    choosePeriod(4);
    expect(log.plan.semesters).toEqual([[], ["DCC002"]]);
    const slide = calls.find(({ target }) => target === card("DCC002"))!;
    expect(slide.keyframes[0]!.translate).toBe("-250px 0px");
    expect(Number(slide.options.duration)).toBeLessThanOrEqual(480);
    const arrows = calls.find(({ target }) => target === document.querySelector("svg.arrows"))!;
    expect(arrows.keyframes[0]).toMatchObject({ opacity: 0 });
    expect(document.activeElement).toBe(card("DCC002"));
  });

  test("with reduced motion nothing slides or grows", () => {
    const calls = fakeAnimations();
    preferReducedMotion();
    show();
    fireEvent.click(card("DCC002"));
    choosePeriod(4);
    expect(calls.flatMap(({ keyframes }) => keyframes).filter((frame) => "translate" in frame || "scale" in frame)).toEqual([]);
  });

  test.each(["getBoundingClientRect", "animate"] as const)("a failure in %s does not stop saving or the focus", (broken) => {
    fakeAnimations();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const log = show();
    vi.spyOn(Element.prototype, broken).mockImplementation(() => {
      throw new Error("no motion");
    });
    fireEvent.click(card("DCC002"));
    choosePeriod(4);
    expect(log.plan.semesters).toEqual([[], ["DCC002"]]);
    expect(document.activeElement).toBe(card("DCC002"));
  });
});

describe("double-tap guard and focus polish", () => {
  test("a double tap on remove period removes only one period, and after 500 ms removes another", () => {
    vi.useFakeTimers();
    try {
      const log = show(fakePlan({ semesters: [["DCC002"], ["DCC006"]] }));
      fireEvent.click(button("Tirar o 1º período"), { detail: 1 });
      act(() => vi.advanceTimersByTime(250));
      // Second tap lands on the shifted 1st period's X.
      fireEvent.click(button("Tirar o 1º período"), { detail: 1 });
      expect(log.plan.past).toHaveLength(1);
      // Desfazer works after its 300 ms guard, still inside the 500 ms board window.
      act(() => vi.advanceTimersByTime(100));
      fireEvent.click(button("Desfazer"), { detail: 1 });
      expect(log.plan.past).toHaveLength(2);

      // Two intentional clicks > 500 ms apart remove two periods.
      fireEvent.click(button("Tirar o 1º período"), { detail: 1 });
      act(() => vi.advanceTimersByTime(550));
      fireEvent.click(button("Tirar o 1º período"), { detail: 1 });
      expect(log.plan.past).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });

  test("a double tap on Adicionar in AddSheet adds only one subject, and keyboard is never blocked", () => {
    vi.useFakeTimers();
    try {
      const log = show(fakePlan({ semesters: [[], []] }));
      fireEvent.click(button("Adicionar matéria ao 3º período"), { detail: 1 });
      fireEvent.click(within(sheet()).getByRole("button", { name: "Adicionar Redes" }), { detail: 1 });
      act(() => vi.advanceTimersByTime(200));
      fireEvent.click(within(sheet()).getByRole("button", { name: "Adicionar Estruturas de Dados" }), { detail: 1 });
      expect(log.plan.semesters[0]).toEqual(["DCC005"]);

      // Keyboard (detail: 0) is never blocked, even right away.
      fireEvent.click(within(sheet()).getByRole("button", { name: "Adicionar Estruturas de Dados" }), { detail: 0 });
      expect(log.plan.semesters[0]).toEqual(["DCC005", "DCC002"]);

      // Another pointer click > 500 ms later works.
      act(() => vi.advanceTimersByTime(550));
      fireEvent.click(within(sheet()).getByRole("button", { name: "Adicionar Algoritmos" }), { detail: 1 });
      expect(log.plan.semesters[0]).toEqual(["DCC005", "DCC002", "DCC003"]);
    } finally {
      vi.useRealTimers();
    }
  });

  test("a double tap on Tirar do plano does not open the card behind it", () => {
    vi.useFakeTimers();
    try {
      show(fakePlan({ semesters: [["DCC002", "DCC005"], []] }));
      fireEvent.click(card("DCC002"), { detail: 1 });
      fireEvent.click(within(sheet()).getByRole("button", { name: "Tirar do plano" }), { detail: 1 });
      expect(screen.queryByRole("dialog")).toBeNull();
      act(() => vi.advanceTimersByTime(200));
      // Second click falls on the card that was behind the button.
      fireEvent.click(card("DCC005"), { detail: 1 });
      expect(screen.queryByRole("dialog")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  test("opening and closing a card without changes does not repeat the last announcement", () => {
    show();
    fireEvent.click(button("Tirar o 4º período"));
    expect(announced()).toContain("Tirei o 4º período.");
    fireEvent.click(card("DCC002"));
    fireEvent.click(within(sheet()).getByRole("button", { name: "Fechar" }));
    expect(announced()).toBe("");
  });

  test("an expired notice inside a sheet does not come back when closing the sheet", () => {
    vi.useFakeTimers();
    try {
      show();
      fireEvent.click(button("Adicionar matéria ao 3º período"));
      fireEvent.click(within(sheet()).getByRole("button", { name: "Adicionar Redes" }));
      expect(within(sheet()).getByRole("button", { name: "Desfazer" })).toBeTruthy();
      act(() => vi.advanceTimersByTime(9000));
      expect(within(sheet()).queryByRole("button", { name: "Desfazer" })).toBeNull();
      fireEvent.click(within(sheet()).getByRole("button", { name: "Fechar" }));
      expect(absent("Desfazer")).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  test("when Desfazer expires while focused, focus moves to a useful control on the board", () => {
    vi.useFakeTimers();
    const query = Element.prototype.querySelector;
    // In a real browser, programmatic focus after a mouse click does not match :focus-visible.
    const spy = vi.spyOn(Element.prototype, "querySelector").mockImplementation(function (this: Element, selector: string) {
      if (selector === ":focus-visible") return null;
      return query.call(this, selector);
    });
    try {
      show();
      fireEvent.click(button("Tirar o 4º período"), { detail: 1 });
      expect(document.activeElement).toBe(button("Desfazer"));
      act(() => vi.advanceTimersByTime(9000));
      expect(absent("Desfazer")).toBe(true);
      expect(document.activeElement).not.toBe(document.body);
      expect(document.querySelector(".board-view")?.contains(document.activeElement)).toBe(true);
    } finally {
      spy.mockRestore();
      vi.useRealTimers();
    }
  });

  test("when Desfazer expires by timer while focused, focus moves without scrolling the board or page", () => {
    vi.useFakeTimers();
    const query = Element.prototype.querySelector;
    const spy = vi.spyOn(Element.prototype, "querySelector").mockImplementation(function (this: Element, selector: string) {
      if (selector === ":focus-visible") return null;
      return query.call(this, selector);
    });
    const originalScrollIntoView = Element.prototype.scrollIntoView;
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    const windowScroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    try {
      show();
      fireEvent.click(button("Tirar o 4º período"), { detail: 1 });
      scrollIntoView.mockClear();
      windowScroll.mockClear();
      expect(document.activeElement).toBe(button("Desfazer"));
      act(() => vi.advanceTimersByTime(9000));
      expect(absent("Desfazer")).toBe(true);
      expect(document.activeElement).not.toBe(document.body);
      expect(document.querySelector(".board-view")?.contains(document.activeElement)).toBe(true);
      expect(scrollIntoView).not.toHaveBeenCalled();
      expect(windowScroll).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
      Element.prototype.scrollIntoView = originalScrollIntoView;
      windowScroll.mockRestore();
      vi.useRealTimers();
    }
  });

  test("closing a notice with × keeps the change and moves focus to a useful control", () => {
    const log = show();
    fireEvent.click(button("Tirar o 4º período"));
    expect(log.plan.semesters).toHaveLength(1);
    const closeBtn = button("Fechar aviso");
    closeBtn.focus();
    fireEvent.click(closeBtn);
    expect(log.plan.semesters).toHaveLength(1);
    expect(absent("Desfazer")).toBe(true);
    expect(document.activeElement).not.toBe(document.body);
    expect(document.querySelector(".board-view")?.contains(document.activeElement)).toBe(true);
  });

  test("Escape during mouse drag suppresses the click when releasing over the card later", () => {
    vi.useFakeTimers();
    try {
      show();
      const target = card("DCC002");
      document.elementFromPoint = () => column(4);
      fireEvent.pointerDown(target, { pointerType: "mouse", button: 0, clientX: 10, clientY: 10, isPrimary: true });
      fireEvent.pointerMove(window, { pointerType: "mouse", clientX: 90, clientY: 40 });
      fireEvent.keyDown(window, { key: "Escape" });
      act(() => vi.advanceTimersByTime(300));
      // User releases the mouse button back over the card.
      fireEvent.pointerUp(window, { pointerType: "mouse", clientX: 10, clientY: 10 });
      fireEvent.click(target, { detail: 1 });
      expect(screen.queryByRole("dialog")).toBeNull();
    } finally {
      delete (document as Partial<Document>).elementFromPoint;
      vi.useRealTimers();
    }
  });

  test("holding the pointer at the edge keeps scrolling the board while dragging", () => {
    vi.useFakeTimers();
    try {
      show();
      const scroller = document.querySelector<HTMLElement>(".board-scroll")!;
      vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue({ left: 0, right: 360, width: 360 } as DOMRect);
      document.elementFromPoint = () => column(4);
      const target = card("DCC002");
      fireEvent.pointerDown(target, { pointerType: "mouse", button: 0, clientX: 200, clientY: 50, isPrimary: true });
      fireEvent.pointerMove(window, { pointerType: "mouse", clientX: 350, clientY: 50 });
      const afterMove = scroller.scrollLeft;
      act(() => vi.advanceTimersByTime(100));
      expect(scroller.scrollLeft).toBeGreaterThan(afterMove);
      fireEvent.pointerUp(window, { pointerType: "mouse", clientX: 350, clientY: 50 });
    } finally {
      delete (document as Partial<Document>).elementFromPoint;
      vi.useRealTimers();
    }
  });
});

describe("the minimum of periods", () => {
  /** In the fourth period, with one column more than the minimum of the course. */
  function oneOver(course: string) {
    const version = catalog.courses.find(({ id }) => id === course)!.versions.find(({ current }) => current)!;
    const chosen = { course, version: version.id, pathway: version.pathways[0]!.id, profiles: [], currentPeriod: 4 };
    const plan = startPlan(catalog, chosen, regularPast(catalog, chosen));
    const semesters = Array.from({ length: version.minSemesters! + 1 - 3 }, (_, index) => plan.semesters[index] ?? []);
    return { min: version.minSemesters!, plan: { ...plan, semesters } };
  }

  test.each(["bcc", "bmc"])("%s: only a period after the minimum has Excluir and the X", (course) => {
    const { min, plan } = oneOver(course);
    show(plan, catalog);
    expect(periods()).toHaveLength(min + 1);
    expect(absent(`Tirar o ${min}º período`)).toBe(true);
    expect(absent("Tirar o 1º período")).toBe(true);
    expect(button(`Tirar o ${min + 1}º período`)).toBeTruthy();
    fireEvent.click(button(`Mover o ${min}º período`));
    expect(absent("Excluir período")).toBe(true);
    fireEvent.click(button(`Mover o ${min + 1}º período`));
    expect(button("Excluir período")).toBeTruthy();
  });

  test("the rule is about the position: the period that moves past the minimum can be taken out", () => {
    const { min, plan } = oneOver("bcc");
    const marked = { ...plan, semesters: plan.semesters.map((codes, i) => (i === min - 4 ? ["DCC030"] : codes)) };
    const log = show(marked, catalog);
    fireEvent.click(button(`Mover o ${min}º período`));
    fireEvent.click(button("Mover para depois"));
    expect(codesIn(min + 1)).toEqual(["DCC030"]);
    expect(absent(`Tirar o ${min}º período`)).toBe(true);
    fireEvent.click(button(`Tirar o ${min + 1}º período`));
    expect(log.plan.past!.length + log.plan.semesters.length).toBe(min);
  });
});

describe("moving periods", () => {
  test("the handle menu moves a period by keyboard, announces changes, keeps focus on the handle, and undoes", () => {
    const start = fakePlan({ semesters: [["DCC002"], ["DCC006"]] });
    const log = show(start);

    // Move 4th period (future) before 3rd (agora): currentPeriod stays 3, so both stay in future.
    fireEvent.click(button("Mover o 4º período"));
    expect(button("Mover para depois").hasAttribute("disabled")).toBe(true);
    fireEvent.click(button("Mover para antes"));
    expect(log.plan.past).toEqual([["DCC001", "MAT001"], []]);
    expect(log.plan.semesters).toEqual([["DCC006"], ["DCC002"]]);
    expect(log.plan.currentPeriod).toBe(3);
    expect(announced()).toContain("O 4º período virou o 3º.");
    expect(document.activeElement).toBe(button("Mover o 3º período"));

    // Undo restores the exact plan and focus returns to the handle.
    undo();
    expect(log.plan).toEqual(start);
    expect(document.activeElement).toBe(button("Mover o 4º período"));
  });

  test("Escape closes the handle menu and returns focus to the handle", () => {
    show();
    const handle = button("Mover o 3º período");
    fireEvent.click(handle);
    expect(button("Mover para antes")).toBeTruthy();
    fireEvent.keyDown(button("Mover para antes"), { key: "Escape" });
    expect(absent("Mover para antes")).toBe(true);
    expect(document.activeElement).toBe(handle);
  });

  test.each(["mouse", "touch"] as const)("dragging a period by its handle with %s moves the column without opening the menu", (pointerType) => {
    const start = fakePlan({ semesters: [["DCC002"], ["DCC006"]] });
    const log = show(start);
    const cols = [...document.querySelectorAll<HTMLElement>("[data-column]")];
    cols.forEach((col, i) => {
      Object.defineProperty(col, "offsetLeft", { configurable: true, value: i * 250 });
      Object.defineProperty(col, "offsetWidth", { configurable: true, value: 200 });
    });

    const handle = button("Mover o 4º período");
    hold(handle, { pointerType, button: 0, pointerId: 1, isPrimary: true, clientX: 850, clientY: 20 });
    fireEvent.pointerMove(window, { pointerType, pointerId: 1, clientX: 100, clientY: 20 });
    fireEvent.pointerUp(window, { pointerType, pointerId: 1, clientX: 100, clientY: 20 });
    fireEvent.click(handle, { detail: 1 });

    expect(log.plan.past).toEqual([["DCC006"], ["DCC001", "MAT001"]]);
    expect(log.plan.semesters).toEqual([[], ["DCC002"]]);
    expect(log.plan.currentPeriod).toBe(3);
    expect(log.plan.completed).toContain("DCC006");
    expect(absent("Mover para antes")).toBe(true);
    expect(document.activeElement).toBe(button("Mover o 1º período"));
  });

  describe("the wait before a period can be dragged", () => {
    const at = (clientX: number) => ({ pointerType: "mouse", button: 0, pointerId: 1, isPrimary: true, clientX, clientY: 20 });
    const bar = () => document.querySelector(".hold:not(.draining)");
    const lifted = () => document.querySelector(".kol-dragging") !== null;
    const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());

    test("a bar fills up, and only then the column is lifted", () => {
      show();
      fireEvent.pointerDown(button("Mover o 4º período"), at(850));
      expect(column(4).querySelector(".hold")!.getAttribute("aria-hidden")).toBe("true");
      wait(HOLD_MS - 1);
      expect(bar()).not.toBeNull();
      expect(lifted()).toBe(false);
      wait(1);
      expect(bar()).toBeNull();
      expect(lifted()).toBe(true);
      fireEvent.pointerUp(window, at(850));
      expect(lifted()).toBe(false);
    });

    test("moving too soon gives up, and a finger that trembles does not", () => {
      const log = show();
      const handle = button("Mover o 4º período");
      fireEvent.pointerDown(handle, at(850));
      wait(500);
      fireEvent.pointerMove(window, at(854));
      expect(bar()).not.toBeNull();
      fireEvent.pointerMove(window, at(100));
      expect(bar()).toBeNull();
      wait(HOLD_MS);
      expect(document.querySelector(".hold")).toBeNull();
      expect(lifted()).toBe(false);
      fireEvent.pointerUp(window, at(100));
      expect(log.saves).toBe(0);
    });

    test("letting go too soon still opens the menu, and after the wait it does not", () => {
      show();
      const handle = button("Mover o 4º período");
      fireEvent.pointerDown(handle, at(850));
      wait(300);
      fireEvent.pointerUp(window, at(850));
      fireEvent.click(handle, { detail: 1 });
      expect(button("Mover para antes")).toBeTruthy();
      wait(HOLD_MS);
      expect(lifted()).toBe(false);

      fireEvent.click(handle, { detail: 1 });
      wait(HOLD_MS);
      fireEvent.pointerDown(handle, at(850));
      wait(HOLD_MS);
      fireEvent.pointerUp(window, at(850));
      fireEvent.click(handle, { detail: 1 });
      wait(HOLD_MS);
      expect(absent("Mover para antes")).toBe(true);
    });

    test("a long press does not open the menu of the phone", () => {
      show();
      const touch = { ...at(850), pointerType: "touch" };
      fireEvent.pointerDown(button("Mover o 4º período"), touch);
      expect(fireEvent.contextMenu(button("Mover o 4º período"))).toBe(false);
      fireEvent.pointerUp(window, touch);
      expect(fireEvent.contextMenu(button("Mover o 4º período"))).toBe(true);
    });
  });

  test("Escape cancels column drag without moving or opening the handle menu", () => {
    const start = fakePlan({ semesters: [["DCC002"], ["DCC006"]] });
    const log = show(start);
    const cols = [...document.querySelectorAll<HTMLElement>("[data-column]")];
    cols.forEach((col, i) => {
      Object.defineProperty(col, "offsetLeft", { configurable: true, value: i * 250 });
      Object.defineProperty(col, "offsetWidth", { configurable: true, value: 200 });
    });

    const handle = button("Mover o 4º período");
    hold(handle, { pointerType: "mouse", button: 0, pointerId: 1, isPrimary: true, clientX: 850, clientY: 20 });
    fireEvent.pointerMove(window, { pointerType: "mouse", pointerId: 1, clientX: 100, clientY: 20 });
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.pointerUp(window, { pointerType: "mouse", pointerId: 1, clientX: 850, clientY: 20 });
    fireEvent.click(handle, { detail: 1 });

    expect(log.saves).toBe(0);
    expect(absent("Mover para antes")).toBe(true);
  });

  test("closing a sheet with an active notice continues its remaining time instead of restarting", () => {
    vi.useFakeTimers();
    try {
      show();
      fireEvent.click(button("Adicionar matéria ao 3º período"));
      fireEvent.click(within(sheet()).getByRole("button", { name: "Adicionar Redes" }));
      expect(within(sheet()).getByRole("button", { name: "Desfazer" })).toBeTruthy();

      // Let 5 s pass inside the sheet -> 3 s remaining out of 8 s.
      act(() => vi.advanceTimersByTime(5000));
      fireEvent.click(within(sheet()).getByRole("button", { name: "Fechar" }));
      expect(button("Desfazer")).toBeTruthy();
      const bar = document.querySelector<HTMLElement>(".board-toast .undo-bar")!;
      expect(bar.style.animationDelay).toBe("-5000ms");

      // Still alive at +2.5 s (7.5 s total), gone at +3.5 s (8.5 s total, NOT restarted to 8 s).
      act(() => vi.advanceTimersByTime(2500));
      expect(button("Desfazer")).toBeTruthy();
      act(() => vi.advanceTimersByTime(1000));
      expect(absent("Desfazer")).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  test("Excluir período in the handle menu removes the period like X", () => {
    const start = fakePlan({ semesters: [["DCC002"], ["DCC006"]] });
    const log = show(start);

    fireEvent.click(button("Mover o 4º período"));
    fireEvent.click(button("Excluir período"));
    expect(log.plan.semesters).toEqual([["DCC002"]]);
    expect(announced()).toContain("Tirei o 4º período.");
    expect(document.activeElement).toBe(button("Desfazer"));
    undo();
    expect(log.plan).toEqual(start);
  });

  test("Esvaziar período takes the subjects out, keeps the column, and undoes", () => {
    const start = fakePlan({ semesters: [["DCC002"], []] });
    const log = show(start);

    fireEvent.click(button("Mover o 1º período"));
    fireEvent.click(button("Esvaziar período"));
    expect(log.plan.past).toEqual([[], []]);
    expect(log.plan.completed).toEqual([]);
    expect(periods()).toHaveLength(4);
    expect(announced()).toContain("As matérias do 1º período saíram do plano.");
    expect(document.activeElement).toBe(button("Desfazer"));
    undo();
    expect(log.plan).toEqual(start);
    // The handle, at the top of the column: the foot would pull the page down.
    expect(document.activeElement).toBe(button("Mover o 1º período"));

    // Not offered on a period that is already empty.
    fireEvent.click(button("Mover o 2º período"));
    expect(absent("Esvaziar período")).toBe(true);
    expect(button("Excluir período")).toBeTruthy();
  });

  test("FAB and handle menus exit inert for 120 ms and handle rapid open/close cleanly", () => {
    vi.useFakeTimers();
    try {
      show();
      fireEvent.click(button("Adicionar"));
      expect(document.querySelector(".fab-menu")).toBeTruthy();
      fireEvent.click(button("Adicionar"));

      // Exiting: hidden from roles, inert, then removed after 120 ms.
      expect(absent("Período")).toBe(true);
      const leavingMenu = document.querySelector<HTMLElement>(".fab-menu");
      expect(leavingMenu).toBeTruthy();
      expect(leavingMenu!.classList.contains("pop-out")).toBe(true);
      expect(leavingMenu!.hasAttribute("inert")).toBe(true);

      // Reopen mid-exit: cancels leaving cleanly.
      act(() => vi.advanceTimersByTime(60));
      fireEvent.click(button("Adicionar"));
      expect(button("Período")).toBeTruthy();
      expect(document.querySelector(".fab-menu")!.classList.contains("pop-out")).toBe(false);

      // Close again and let exit finish.
      fireEvent.click(button("Adicionar"));
      act(() => vi.advanceTimersByTime(150));
      expect(document.querySelector(".fab-menu")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  test("dropping a dragged period outside the board cancels the move", () => {
    const start = fakePlan({ semesters: [["DCC002"], ["DCC006"]] });
    const log = show(start);
    const scroller = document.querySelector<HTMLElement>(".board-scroll")!;
    vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue({
      left: 0,
      right: 1000,
      top: 100,
      bottom: 600,
      width: 1000,
      height: 500,
    } as DOMRect);
    const cols = [...document.querySelectorAll<HTMLElement>("[data-column]")];
    cols.forEach((col, i) => {
      Object.defineProperty(col, "offsetLeft", { configurable: true, value: i * 250 });
      Object.defineProperty(col, "offsetWidth", { configurable: true, value: 200 });
    });

    const handle = button("Mover o 4º período");
    hold(handle, { pointerType: "mouse", button: 0, pointerId: 1, isPrimary: true, clientX: 850, clientY: 140 });
    // Drag sideways AND up onto the site header (y = 20 < top = 100).
    fireEvent.pointerMove(window, { pointerType: "mouse", pointerId: 1, clientX: 100, clientY: 20 });
    fireEvent.pointerUp(window, { pointerType: "mouse", pointerId: 1, clientX: 100, clientY: 20 });
    expect(log.saves).toBe(0);
  });

  test("edge scrolling stops at the board maxScroll measured when drag started", () => {
    vi.useFakeTimers();
    try {
      show();
      const scroller = document.querySelector<HTMLElement>(".board-scroll")!;
      vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue({ left: 0, right: 360, top: 0, bottom: 500, width: 360, height: 500 } as DOMRect);
      Object.defineProperty(scroller, "clientWidth", { configurable: true, value: 360 });
      Object.defineProperty(scroller, "scrollWidth", { configurable: true, value: 400 });
      document.elementFromPoint = () => column(4);

      const target = card("DCC002");
      fireEvent.pointerDown(target, { pointerType: "mouse", button: 0, clientX: 200, clientY: 50, isPrimary: true });
      fireEvent.pointerMove(window, { pointerType: "mouse", clientX: 350, clientY: 50 });
      // Even if translated element inflates scrollWidth, scrollLeft must stop at 400 - 360 = 40.
      Object.defineProperty(scroller, "scrollWidth", { configurable: true, value: 2000 });
      act(() => vi.advanceTimersByTime(300));
      expect(scroller.scrollLeft).toBe(40);
      fireEvent.pointerUp(window, { pointerType: "mouse", clientX: 350, clientY: 50 });
    } finally {
      delete (document as Partial<Document>).elementFromPoint;
      vi.useRealTimers();
    }
  });

  test("moving agora left at the course limit reorders without creating a period", () => {
    const limited = structuredClone(fake);
    limited.courses[0]!.versions[0]!.maxSemesters = 3;
    const start = fakePlan({ semesters: [["DCC002"]] });
    const log = show(start, limited);

    fireEvent.click(button("Mover o 3º período"));
    fireEvent.click(button("Mover para antes"));
    expect(log.plan.currentPeriod).toBe(3);
    expect(log.plan.past!.length + log.plan.semesters.length).toBe(3);
    expect(log.plan.past![1]).toEqual(["DCC002"]);
    expect(log.plan.semesters).toEqual([[]]);
  });

  test("choosing the current period brings its column sideways and leaves the page where it is", () => {
    show();
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(200);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(2000);
    vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockReturnValue(300);
    const page = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    fireEvent.change(screen.getByLabelText("Período atual"), { target: { value: "1" } });
    expect(within(column(1)).getByText("agora")).toBeTruthy();
    expect(page).not.toHaveBeenCalled();
  });

  test.each(["Desfazer", "Fechar aviso"])("%s after choosing the period returns to the field and leaves the page", (name) => {
    show();
    const select = screen.getByLabelText("Período atual");
    fireEvent.change(select, { target: { value: "1" } });
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(200);
    button(name).focus();
    fireEvent.click(button(name));
    expect(document.activeElement).toBe(screen.getByLabelText("Período atual"));
  });

  test("Período atual select advances, rewinds, keeps focus, and undoes preserving unchecked past subjects", () => {
    const start = fakePlan({
      currentPeriod: 3,
      completed: ["MAT001"], // DCC001 in past period 1 is unchecked
      past: [["DCC001", "MAT001"], []],
      semesters: [["DCC002"], ["DCC006"]],
    });
    const log = show(start);
    const select = screen.getByLabelText("Período atual") as HTMLSelectElement;
    expect(select.value).toBe("3");

    // Advance 3 -> 4: DCC002 becomes completed, unchecked DCC001 stays unchecked
    select.focus();
    fireEvent.change(select, { target: { value: "4" } });
    expect(log.plan.currentPeriod).toBe(4);
    expect(log.plan.completed).toContain("DCC002");
    expect(log.plan.completed).not.toContain("DCC001");
    expect(announced()).toContain("Período atual: 4º período.");
    expect(announced()).toContain("1 matéria marcada como cursada");
    expect(document.activeElement).toBe(select);

    // Undo restores exact plan including unchecked DCC001
    undo();
    expect(log.plan).toEqual(start);

    // Arrow key opens picker instead of immediately changing the plan
    const showPicker = vi.fn();
    Object.defineProperty(select, "showPicker", { configurable: true, value: showPicker });
    fireEvent.keyDown(select, { key: "ArrowDown" });
    expect(showPicker).toHaveBeenCalledTimes(1);
    expect(log.plan.currentPeriod).toBe(3);
  });

  test("removing a past period announces the new current period", () => {
    const start = fakePlan({
      currentPeriod: 3,
      past: [["DCC001"], ["MAT001"]],
      semesters: [["DCC002"]],
    });
    const log = show(start);
    fireEvent.click(button("Mover o 1º período"));
    fireEvent.click(button("Excluir período"));
    expect(log.plan.currentPeriod).toBe(2);
    expect(announced()).toContain("Agora você está no 2º período.");
  });

  test("tabbing out of the handle menu closes it", () => {
    vi.useFakeTimers();
    try {
      show(fakePlan({ semesters: [["DCC002"], ["DCC006"]] }));
      const handle = button("Mover o 3º período");
      fireEvent.click(handle);
      const exclude = button("Excluir período");
      exclude.focus();
      expect(handle.getAttribute("aria-expanded")).toBe("true");

      // Focus moves outside .kol-move (e.g. Tab to the next control).
      fireEvent.blur(exclude, { relatedTarget: button("Adicionar matéria ao 3º período") });
      expect(handle.getAttribute("aria-expanded")).toBe("false");
      act(() => vi.advanceTimersByTime(150));
      expect(document.querySelector(".kol-move-menu")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  test("double-tap after Mover para depois prevents focus from moving to the card underneath", () => {
    show(fakePlan({ semesters: [["DCC002"], ["DCC006"]] }));
    fireEvent.click(button("Mover o 3º período"), { detail: 1 });
    fireEvent.click(button("Mover para depois"), { detail: 1 });
    const movedHandle = button("Mover o 4º período");
    expect(document.activeElement).toBe(movedHandle);

    // Second tap lands on a card behind where the menu was: mousedown must be defaultPrevented
    // so the browser keeps focus on the handle, while Desfazer remains clickable.
    const under = card("DCC006");
    const allowed = fireEvent.mouseDown(under, { button: 0, detail: 2 });
    expect(allowed).toBe(false);
    expect(document.activeElement).toBe(movedHandle);

    const undoAllowed = fireEvent.mouseDown(button("Desfazer"), { button: 0, detail: 1 });
    expect(undoAllowed).toBe(true);
  });

  test("handle menu clamps inside the visible board area for any column and keeps transform-origin on the handle", () => {
    show(fakePlan({ semesters: [["DCC002"], ["DCC006"]] }));
    const scroller = document.querySelector<HTMLElement>(".board-scroll")!;
    vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue({
      left: 0,
      right: 360,
      top: 0,
      bottom: 740,
      width: 360,
      height: 740,
    } as DOMRect);

    // Middle column (2º período) positioned near the right edge of a 360 px viewport.
    const col2 = column(2)!;
    const head2 = col2.querySelector<HTMLElement>(".kol-head")!;
    const handle2 = col2.querySelector<HTMLElement>(".kol-handle")!;
    vi.spyOn(head2, "getBoundingClientRect").mockReturnValue({
      left: 260,
      right: 520,
      top: 100,
      bottom: 144,
      width: 260,
      height: 44,
    } as DOMRect);
    vi.spyOn(handle2, "getBoundingClientRect").mockReturnValue({
      left: 254,
      right: 298,
      top: 100,
      bottom: 144,
      width: 44,
      height: 44,
    } as DOMRect);
    const offsetWidthSpy = vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
      return this.classList.contains("kol-move-menu") ? 220 : 0;
    });

    try {
      fireEvent.click(handle2);
      const menu = col2.querySelector<HTMLElement>(".kol-move-menu")!;
      // Without clamping, left=0 puts the menu at 260..480 (overflowing 360).
      // With clamping to [8, 352], menu sits at 132..352 -> left offset = 132 - 260 = -128px.
      const leftPx = Number.parseFloat(menu.style.left);
      expect(leftPx).toBeLessThanOrEqual(-120);
      expect(260 + leftPx).toBeGreaterThanOrEqual(8);
      expect(260 + leftPx + 220).toBeLessThanOrEqual(352);
      // transform-origin points back to the handle center (276 - 132 = 144px).
      expect(menu.style.getPropertyValue("--pop-origin")).toBe("144px top");

      // Column half-hidden on the left: clamps right to stay inside visibleLeft (8px).
      const col1 = column(1)!;
      const head1 = col1.querySelector<HTMLElement>(".kol-head")!;
      const handle1 = col1.querySelector<HTMLElement>(".kol-handle")!;
      vi.spyOn(head1, "getBoundingClientRect").mockReturnValue({
        left: -40,
        right: 220,
        top: 100,
        bottom: 144,
        width: 260,
        height: 44,
      } as DOMRect);
      vi.spyOn(handle1, "getBoundingClientRect").mockReturnValue({
        left: -10,
        right: 34,
        top: 100,
        bottom: 144,
        width: 44,
        height: 44,
      } as DOMRect);
      fireEvent.click(handle1);
      const leftMenu = col1.querySelector<HTMLElement>(".kol-move-menu")!;
      const leftOffset = Number.parseFloat(leftMenu.style.left);
      expect(-40 + leftOffset).toBe(8);
      expect(leftMenu.style.getPropertyValue("--pop-origin")).toBe("4px top");
    } finally {
      offsetWidthSpy.mockRestore();
    }
  });

  test("a short board makes room for the whole handle menu while it is open", () => {
    vi.useFakeTimers();
    const scrollIntoView = vi.fn();
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrollIntoView;
    try {
      show(fakePlan({ semesters: [[], []] }));
      const scroller = document.querySelector<HTMLElement>(".board-scroll")!;
      vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue({ left: 0, right: 360, top: 100, bottom: 200 } as DOMRect);
      const headTop = { left: 24, right: 248, top: 116, bottom: 160 } as DOMRect;
      for (const head of document.querySelectorAll(".kol-head")) {
        vi.spyOn(head, "getBoundingClientRect").mockReturnValue(headTop);
      }
      const inMenu = (element: HTMLElement, size: number) => (element.classList.contains("kol-move-menu") ? size : 0);
      let menuHeight = 180;
      vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
        return inMenu(this, 220);
      });
      vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) {
        return inMenu(this, 48);
      });
      vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
        return inMenu(this, menuHeight);
      });

      const handle = button("Mover o 3º período");
      fireEvent.click(handle);
      // 16 px down to the header, 48 to the menu, 180 of menu and 14 for its shadow.
      expect(scroller.style.minHeight).toBe("258px");
      expect(scrollIntoView.mock.contexts).toEqual([document.querySelector(".kol-move-menu")]);
      expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" });

      // Another menu, with one more item: the room follows its height.
      menuHeight = 230;
      fireEvent.click(button("Mover o 4º período"));
      expect(scroller.style.minHeight).toBe("308px");

      // The room stays while the menu leaves, and goes with it.
      fireEvent.keyDown(button("Excluir período"), { key: "Escape" });
      expect(scroller.style.minHeight).toBe("308px");
      act(() => vi.advanceTimersByTime(150));
      expect(scroller.style.minHeight).toBe("");
    } finally {
      Element.prototype.scrollIntoView = original;
      vi.useRealTimers();
    }
  });
});

/** Turning the phone changes the width, and everything measured when the drag began goes stale. */
describe("resizing the window during a drag", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete (document as Partial<Document>).elementFromPoint;
  });

  function resizeTo(width: number, height: number) {
    vi.stubGlobal("innerWidth", width);
    vi.stubGlobal("innerHeight", height);
    fireEvent(window, new Event("resize"));
  }

  function showPeriods() {
    resizeTo(360, 740);
    const log = show(fakePlan({ semesters: [["DCC002"], ["DCC006"]] }));
    const cols = [...document.querySelectorAll<HTMLElement>("[data-column]")];
    cols.forEach((col, i) => {
      Object.defineProperty(col, "offsetLeft", { configurable: true, value: i * 250 });
      Object.defineProperty(col, "offsetWidth", { configurable: true, value: 200 });
    });
    return { log, cols, handle: button("Mover o 4º período") };
  }

  const at = (clientX: number) => ({ pointerType: "mouse", button: 0, pointerId: 1, isPrimary: true, clientX, clientY: 20 });

  test("a new width cancels the period drag and leaves the plan intact", () => {
    const { log, cols, handle } = showPeriods();
    hold(handle, at(850));
    fireEvent.pointerMove(window, at(100));
    expect(cols[0]!.style.translate).not.toBe("");

    resizeTo(740, 360);
    expect(cols.map((col) => col.style.translate)).toEqual(cols.map(() => ""));
    expect(document.querySelector(".dragging-column, .kol-dragging")).toBeNull();

    fireEvent.pointerMove(window, at(100));
    fireEvent.pointerUp(window, at(100));
    fireEvent.click(handle, { detail: 1 });
    expect(log.saves).toBe(0);
    expect(cols.map((col) => col.style.translate)).toEqual(cols.map(() => ""));
    expect(absent("Mover para antes")).toBe(true);
  });

  test("a new width cancels the subject drag and leaves the plan intact", () => {
    resizeTo(360, 740);
    const log = show();
    document.elementFromPoint = () => column(4);
    const target = card("DCC002");
    fireEvent.pointerDown(target, at(200));
    fireEvent.pointerMove(window, at(350));
    expect(target.style.translate).not.toBe("");

    resizeTo(740, 360);
    expect(target.style.translate).toBe("");
    expect(document.querySelector("[data-dragging], .over")).toBeNull();

    fireEvent.pointerUp(window, at(350));
    fireEvent.click(target, { detail: 1 });
    expect(log.saves).toBe(0);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("a new width before the pointer moves gives up on the drag", () => {
    const { log, cols, handle } = showPeriods();
    hold(handle, at(850));
    resizeTo(740, 360);
    fireEvent.pointerMove(window, at(100));
    fireEvent.pointerUp(window, at(100));
    expect(log.saves).toBe(0);
    expect(cols.map((col) => col.style.translate)).toEqual(cols.map(() => ""));
  });

  test("a new width during the wait gives up on it", () => {
    const { log, handle } = showPeriods();
    vi.useFakeTimers();
    try {
      fireEvent.pointerDown(handle, at(850));
      resizeTo(740, 360);
      act(() => vi.advanceTimersByTime(HOLD_MS));
    } finally {
      vi.useRealTimers();
    }
    fireEvent.pointerMove(window, at(100));
    fireEvent.pointerUp(window, at(100));
    expect(log.saves).toBe(0);
  });

  test("a new height alone keeps the period drag going", () => {
    const { log, handle } = showPeriods();
    hold(handle, at(850));
    fireEvent.pointerMove(window, at(100));
    resizeTo(360, 680);
    fireEvent.pointerUp(window, at(100));
    expect(log.saves).toBe(1);
  });

  test("a new height alone keeps the subject drag going", () => {
    resizeTo(360, 740);
    const log = show();
    document.elementFromPoint = () => column(4);
    fireEvent.pointerDown(card("DCC002"), at(200));
    fireEvent.pointerMove(window, at(350));
    resizeTo(360, 680);
    fireEvent.pointerUp(window, at(350));
    expect(log.saves).toBe(1);
  });
});

describe("path of prerequisites", () => {
  const calculus = () =>
    ({ ...startPlan(catalog, { course: "bcc", version: "2024", pathway: "01", profiles: [], currentPeriod: 1 }, []), semesters: [[], [], [], ["MAT002", "DCC203"]] }) as Plan;
  const enter = (code: string, pointerType = "mouse") => fireEvent.pointerEnter(card(code), { pointerType });
  const ghosts = () =>
    [...document.querySelectorAll<HTMLElement>("[data-ghost]:not(.leaving)")].map((item) => [
      item.dataset.ghost,
      Number(item.closest<HTMLElement>("[data-column]")!.dataset.column) + 1,
    ]);

  test("the mouse over a subject shows all that is missing, and takes it away without touching the plan", () => {
    vi.useFakeTimers();
    try {
      const log = show(calculus(), catalog);
      expect(ghosts()).toEqual([]);
      enter("MAT002");
      expect(ghosts()).toEqual([["MAT001", 2], ["MAT039", 3]]);
      // MAT002 publishes nothing: another curriculum asks for MAT039, and so for what comes before it.
      expect(document.querySelector('[data-ghost="MAT001"]')!.textContent).toContain("Pedida em outro currículo");
      expect(document.querySelector('[data-ghost="MAT039"]')!.textContent).toContain("Pedida em outro currículo");
      expect(card("MAT002").classList).toContain("path");

      fireEvent.pointerLeave(card("MAT002"));
      expect(document.querySelectorAll("[data-ghost].leaving")).toHaveLength(2);
      act(() => void vi.advanceTimersByTime(220));
      expect(document.querySelectorAll("[data-ghost]")).toHaveLength(0);
      expect(log.saves).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  test("what the current curriculum asks for is missing from the plan", () => {
    show({ ...calculus(), semesters: [[], [], ["MAT039"]] }, catalog);
    enter("MAT039");
    expect(document.querySelector('[data-ghost="MAT001"]')!.textContent).toContain("Falta no plano");
  });

  test("coming back in the middle of the fade keeps the same card", () => {
    show(calculus(), catalog);
    enter("MAT002");
    const ghost = document.querySelector('[data-ghost="MAT001"]');
    fireEvent.pointerLeave(card("MAT002"));
    enter("MAT002");
    expect(document.querySelector('[data-ghost="MAT001"]')).toBe(ghost);
    expect(ghost!.classList).not.toContain("leaving");
  });

  test("a finger does not count as passing over, but the touched subject keeps its path", () => {
    show(calculus(), catalog);
    enter("MAT002", "touch");
    expect(ghosts()).toEqual([]);
    fireEvent.click(card("MAT002"));
    expect(ghosts()).toHaveLength(2);
  });

  test.each([
    ["the title", () => screen.getByRole("heading", { name: "Meu plano" })],
    ["the totals", () => document.querySelector<HTMLElement>(".board-summary")!],
  ])("a tap on %s, outside the plan, takes the highlighted path away", (_, place) => {
    openApp(calculus());
    fireEvent.click(card("MAT002"));
    fireEvent.click(button("Fechar"));
    expect(ghosts()).toHaveLength(2);

    fireEvent.click(place());
    expect(ghosts()).toEqual([]);
    expect(card("MAT002").classList).not.toContain("sel");
  });
});

describe("stacked notices", () => {
  const start = () => fakePlan({ semesters: [["DCC002"], ["DCC006"], ["DCC005"]] });
  const texts = (root: ParentNode = document) =>
    [...root.querySelectorAll(".toast-slot:not(.leaving) .undo p")].map((item) => item.textContent);
  const threeChanges = () => {
    fireEvent.click(button("Tirar o 5º período"));
    fireEvent.click(button("Tirar o 4º período"));
    fromMenu("Período");
  };
  /** As the browser does for Enter: a click without a detail. */
  const enter = () => {
    button("Desfazer").focus();
    fireEvent.click(button("Desfazer"), { detail: 0 });
  };

  test("three changes show three notices, and undoing three times gives back the same plan", () => {
    const log = show(start());
    threeChanges();
    expect(texts()).toEqual([
      "Tirei o 5º período.",
      "Tirei o 4º período.",
      "4º período adicionado.",
    ]);
    for (let left = 3; left > 0; left--) undo();
    expect(log.plan).toEqual(start());
    expect(announced()).toBe("Desfeito.");
    expect(absent("Desfazer")).toBe(true);
  });

  test("from the keyboard the focus goes to the next Desfazer, and after the last one to the board", () => {
    const log = show(start());
    threeChanges();
    enter();
    expect(document.activeElement).toBe(button("Desfazer"));
    expect(texts().at(-1)).toBe("Tirei o 4º período.");
    enter();
    expect(document.activeElement).toBe(button("Desfazer"));
    enter();
    expect(log.plan).toEqual(start());
    expect(document.activeElement).toBe(button("Adicionar matéria ao 5º período"));
  });

  test("with the pointer the focus goes to what came back, not to the next Desfazer", () => {
    vi.useFakeTimers();
    try {
      show(start());
      fireEvent.click(button("Tirar o 5º período"));
      fireEvent.click(button("Tirar o 4º período"));
      act(() => vi.advanceTimersByTime(400));
      fireEvent.click(button("Desfazer"), { detail: 1 });
      expect(document.activeElement).toBe(button("Adicionar matéria ao 4º período"));
    } finally {
      vi.useRealTimers();
    }
  });

  test("the field of the current period gets the focus back without scrolling the page", () => {
    show(start());
    const select = screen.getByLabelText("Período atual");
    fireEvent.change(select, { target: { value: "1" } });
    const focus = vi.spyOn(select, "focus");
    undo();
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  test("an open window shows the stack, and it is the same after closing", () => {
    show(start());
    fireEvent.click(button("Tirar o 5º período"));
    fireEvent.click(button("Adicionar matéria ao 3º período"));
    fireEvent.click(within(sheet()).getByRole("button", { name: "Adicionar Redes" }));
    const before = texts(sheet());
    expect(before).toEqual(["Tirei o 5º período.", "Redes entrou no 3º período."]);
    fireEvent.click(within(sheet()).getByRole("button", { name: "Fechar" }));
    expect(texts()).toEqual(before);
  });

  test("closing an older notice keeps its change, and the newest keeps Desfazer", () => {
    const log = show(start());
    fireEvent.click(button("Tirar o 5º período"));
    fireEvent.click(button("Tirar o 4º período"));
    const older = screen.getAllByRole("button", { name: "Fechar aviso" })[0]!;
    older.focus();
    fireEvent.click(older);
    expect(texts()).toEqual(["Tirei o 4º período."]);
    expect(log.plan.semesters).toEqual([["DCC002"]]);
    expect(document.querySelector(".board-view")?.contains(document.activeElement)).toBe(true);
    expect(document.activeElement?.closest(".undo")).toBeNull();
    undo();
    expect(log.plan.semesters).toEqual([["DCC002"], ["DCC006"]]);
    expect(absent("Desfazer")).toBe(true);
  });

  test("closing a window brings the focus out from under the notices of a phone", () => {
    const width = vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
      return this.classList.contains("board-toast") ? window.innerWidth : 0;
    });
    try {
      show(fakePlan());
      const opener = button("Adicionar matéria ao 3º período");
      opener.focus();
      fireEvent.click(opener);
      fireEvent.click(within(sheet()).getByRole("button", { name: "Adicionar Redes" }));
      const brought = vi.fn();
      opener.scrollIntoView = brought;
      fireEvent.click(within(sheet()).getByRole("button", { name: "Fechar" }));
      expect(document.activeElement).toBe(opener);
      expect(brought).toHaveBeenCalled();
    } finally {
      width.mockRestore();
    }
  });
});

describe("verify plan", () => {
  test("opens VerifyPlan with real checkConsistency, focuses period on Ver no quadro, and updates after plan changes", () => {
    // DCC003 in 3º período (col 2) is missing DCC002, and DCC006 is in 4º período (col 3).
    const start = fakePlan({ semesters: [["DCC003"], ["DCC006"]] });
    show(start);

    const verifyBtn = button("Verificar plano");
    verifyBtn.focus();
    fireEvent.click(verifyBtn);
    expect(within(sheet()).getByText(/Algoritmos pede Estruturas de Dados antes/)).toBeTruthy();

    // Closing returns focus to Verificar plano.
    fireEvent.click(within(sheet()).getByRole("button", { name: "Fechar" }));
    expect(document.activeElement).toBe(verifyBtn);

    // "Ver no quadro" closes the sheet and focuses the target period column.
    fireEvent.click(verifyBtn);
    fireEvent.click(within(sheet()).getByRole("button", { name: "Ver 3º período no quadro" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(column(3));

    // After removing 3º período (DCC003), verifying again reflects the updated plan.
    fireEvent.click(button("Tirar o 3º período"));
    fireEvent.click(verifyBtn);
    expect(within(sheet()).queryByText(/Algoritmos pede Estruturas de Dados antes/)).toBeNull();
  });
});

describe("export and import", () => {
  test("importing a CSV of another course replaces the plan and Desfazer restores the exact previous plan", async () => {
    const twoCourses = structuredClone(fake);
    const bccCourse = twoCourses.courses[0]!;
    twoCourses.courses.push({
      id: "bsi",
      name: "Sistemas de Informação",
      versions: structuredClone(bccCourse.versions),
    });

    const initial = fakePlan({ semesters: [["DCC002"], ["DCC006"]] });
    const imported: Plan = {
      schema: 1,
      course: "bsi",
      version: initial.version,
      pathway: initial.pathway,
      profiles: [],
      currentPeriod: 2,
      completed: ["DCC001"],
      past: [["DCC001"]],
      semesters: [["DCC002"]],
    };
    const csv = planToCsv(twoCourses, imported);
    let current = initial;
    function Host() {
      const [plan, setPlan] = useState(initial);
      return (
        <Board
          catalog={twoCourses}
          profiles={[]}
          theme="light"
          plan={plan}
          onPlanChange={(next) => {
            current = next;
            setPlan(next);
          }}
        />
      );
    }
    render(<Host />);

    fireEvent.click(button("Exportar e importar"));
    const input = sheet().querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.change(input, { target: { files: [new File([csv], "plano-bsi.csv", { type: "text/csv" })] } });

    await screen.findByRole("button", { name: "Substituir plano" });
    fireEvent.click(within(sheet()).getByRole("button", { name: "Substituir plano" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(current).toEqual(imported);
    expect(document.querySelector(".board-course")?.textContent).toBe("Sistemas de Informação");
    expect(announced()).toContain("Plano de Sistemas de Informação importado.");

    // Desfazer restores the exact previous plan, including the original course.
    fireEvent.click(button("Desfazer"), { detail: 0 });
    expect(current).toEqual(initial);
    expect(document.querySelector(".board-course")?.textContent).toBe("Ciência da Computação");
  });

  test("adding an outside subject shows the outside-curriculum warning and Desfazer removes it", () => {
    const withOutside = structuredClone(fake);
    withOutside.subjects.EXT101 = {
      code: "EXT101",
      name: "Robótica Externa",
      hours: 60,
      hoursSource: null,
      syllabus: null,
      isTopic: false,
      offers: [],
    };
    const start = fakePlan();
    const log = show(start, withOutside);

    fireEvent.click(button("Adicionar matéria ao 3º período"));
    const searchInput = within(sheet()).getByRole("searchbox", { name: "Buscar por nome ou código" });
    fireEvent.change(searchInput, { target: { value: "robotica" } });
    fireEvent.click(within(sheet()).getByRole("button", { name: "Adicionar Robótica Externa" }));
    fireEvent.click(within(sheet()).getByRole("button", { name: "Fechar" }));

    expect(log.plan.semesters[0]).toContain("EXT101");
    expect(card("EXT101").textContent).toContain("Fora do currículo v de Ciência da Computação.");
    undo();
    expect(log.plan).toEqual(start);
  });
});
