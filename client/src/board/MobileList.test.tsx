import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Catalog, Plan } from "../../../shared/types.ts";
import { Board } from "./Board.tsx";
import { HOLD_MS } from "./hold.ts";
import { fake, fakePlan } from "./sheetsFake.tsx";

let narrow = true;
const listeners = new Set<() => void>();

function setMobile(next: boolean) {
  narrow = next;
  listeners.forEach((fn) => fn());
}

beforeEach(() => {
  localStorage.clear();
  narrow = true;
  listeners.clear();
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("max-width: 600px") ? narrow : false,
    media: query,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function show(start: Plan = fakePlan({ semesters: [["DCC002"], ["DCC006"], ["DCC003"]] }), catalog: Catalog = fake) {
  const log = { plan: start, saves: 0 };
  function Host() {
    const [plan, setPlan] = useState(start);
    return (
      <Board
        catalog={catalog}
        profiles={[]}
        theme="light"
        plan={plan}
        onPlanChange={(next) => {
          log.plan = next;
          log.saves += 1;
          setPlan(next);
        }}
      />
    );
  }
  render(<Host />);
  return log;
}

describe("mobile view switcher and desktop fallback", () => {
  test("defaults to Lista when planejei.view is absent or invalid, and persists switching", () => {
    localStorage.setItem("planejei.view", "estranho");
    show();

    const listBtn = screen.getByRole("button", { name: "Lista" });
    const mapBtn = screen.getByRole("button", { name: "Mapa" });
    expect(listBtn.getAttribute("aria-pressed")).toBe("true");
    expect(mapBtn.getAttribute("aria-pressed")).toBe("false");
    expect(document.querySelector(".ml-list")).not.toBeNull();
    expect(document.querySelector(".board-scroll")).toBeNull();

    fireEvent.click(mapBtn);
    expect(localStorage.getItem("planejei.view")).toBe("map");
    expect(mapBtn.getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector(".ml-list")).toBeNull();

    fireEvent.click(listBtn);
    expect(localStorage.getItem("planejei.view")).toBe("list");
    expect(document.querySelector(".ml-list")).not.toBeNull();
  });

  test("switches cleanly to the desktop board above 600 px without losing the plan", () => {
    const log = show();
    expect(document.querySelector(".ml-list")).not.toBeNull();

    act(() => setMobile(false));
    expect(screen.queryByRole("button", { name: "Lista" })).toBeNull();
    expect(document.querySelector(".board-scroll")).not.toBeNull();
    expect(log.saves).toBe(0);
  });
});

describe("MobileList accordion, card and handle menu", () => {
  test("starts with current and next periods open, toggles on click, and opens SubjectSheet", () => {
    // 5 periods: 0 (past), 1 (past), 2 (current = 3º), 3 (next = 4º), 4 (5º)
    show();
    const toggle = (label: RegExp) => screen.getByRole("button", { name: label });

    expect(toggle(/^1º período/).getAttribute("aria-expanded")).toBe("false");
    expect(toggle(/^2º período/).getAttribute("aria-expanded")).toBe("false");
    expect(toggle(/^3º período/).getAttribute("aria-expanded")).toBe("true");
    expect(toggle(/^4º período/).getAttribute("aria-expanded")).toBe("true");
    expect(toggle(/^5º período/).getAttribute("aria-expanded")).toBe("false");

    // Current period shows "agora", count and hours.
    expect(toggle(/^3º período/).textContent).toContain("agora");
    expect(toggle(/^3º período/).textContent).toContain("1 matéria");
    expect(toggle(/^3º período/).textContent).toContain("60 h");

    // Open 1º período (past) and see "Cursada".
    fireEvent.click(toggle(/^1º período/));
    expect(toggle(/^1º período/).getAttribute("aria-expanded")).toBe("true");
    const firstSection = document.querySelector<HTMLElement>('[data-column="0"]')!;
    expect(firstSection.textContent).toContain("Programação");
    expect(firstSection.textContent).toContain("Cursada");

    // Tapping a subject opens SubjectSheet.
    fireEvent.click(within(firstSection).getByRole("button", { name: /Programação/ }));
    expect(screen.getByRole("dialog", { name: "Programação" })).toBeTruthy();
  });

  test("tapping the period handle opens the menu, moves the period, and Desfazer restores it", () => {
    const start = fakePlan({ semesters: [["DCC002"], ["DCC006"], ["DCC003"]] });
    const log = show(start);

    fireEvent.click(screen.getByRole("button", { name: "Mover o 3º período" }));
    fireEvent.click(screen.getByRole("button", { name: "Mover para depois" }));
    expect(log.plan.semesters[0]).toEqual(["DCC006"]);
    expect(log.plan.semesters[1]).toEqual(["DCC002"]);

    fireEvent.click(screen.getByRole("button", { name: "Desfazer" }), { detail: 0 });
    expect(log.plan).toEqual(start);
  });
});

describe("what follows a change on the list", () => {
  const isOpen = (label: RegExp) => screen.getByRole("button", { name: label }).getAttribute("aria-expanded");

  test("animates without looking for the desktop board", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    show();
    fireEvent.click(screen.getByRole("button", { name: "Mover o 3º período" }));
    fireEvent.click(screen.getByRole("button", { name: "Mover para depois" }));
    fireEvent.click(screen.getByRole("button", { name: "Desfazer" }), { detail: 0 });
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  test("a subject moved by its card stays in sight, in an open period", () => {
    show();
    expect(isOpen(/^5º período/)).toBe("false");
    fireEvent.click(document.querySelector('[data-column="2"] [data-subject="DCC002"]')!);
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("combobox"), { target: { value: "4" } });
    expect(isOpen(/^5º período/)).toBe("true");
    expect(document.querySelector('[data-column="4"] [data-subject="DCC002"]')).not.toBeNull();
  });

  test("a period keeps open or closed when it moves", () => {
    show();
    // The 4th, open, changes places with the 5th, closed.
    fireEvent.click(screen.getByRole("button", { name: "Mover o 4º período" }));
    fireEvent.click(screen.getByRole("button", { name: "Mover para depois" }));
    expect(isOpen(/^4º período/)).toBe("false");
    expect(isOpen(/^5º período/)).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "Desfazer" }), { detail: 0 });
    expect(isOpen(/^4º período/)).toBe("true");
    expect(isOpen(/^5º período/)).toBe("false");
  });

  test("the new current period opens", () => {
    show();
    fireEvent.change(screen.getByRole("combobox", { name: "Período atual" }), { target: { value: "5" } });
    expect(isOpen(/^5º período/)).toBe("true");
  });
});

/** Presses the handle of a period until it can be dragged. */
function hold(handle: HTMLElement, at: object) {
  vi.useFakeTimers();
  try {
    fireEvent.pointerDown(handle, at);
    act(() => void vi.advanceTimersByTime(HOLD_MS));
  } finally {
    vi.useRealTimers();
  }
}

describe("MobileList touch drag", () => {
  function mockListRects() {
    const list = document.querySelector<HTMLElement>(".ml-list")!;
    vi.spyOn(list, "getBoundingClientRect").mockReturnValue({
      left: 0,
      right: 360,
      top: 0,
      bottom: 600,
      width: 360,
      height: 600,
    } as DOMRect);
    const sections = [...list.querySelectorAll<HTMLElement>("[data-column]")];
    sections.forEach((sec, index) => {
      vi.spyOn(sec, "getBoundingClientRect").mockReturnValue({
        left: 16,
        right: 344,
        top: index * 100,
        bottom: (index + 1) * 100 - 8,
        width: 328,
        height: 92,
      } as DOMRect);
    });
    return { list, sections };
  }

  test("drags a subject by its grip to a closed period, opens on dwell, and drops with Desfazer", () => {
    vi.useFakeTimers();
    const start = fakePlan({ semesters: [["DCC002"], ["DCC006"], ["DCC003"]] });
    const log = show(start);
    const { sections } = mockListRects();

    // 5º período (index 4) starts closed.
    const fifthToggle = screen.getByRole("button", { name: /^5º período/ });
    expect(fifthToggle.getAttribute("aria-expanded")).toBe("false");

    const row = document.querySelector<HTMLElement>('[data-column="2"] [data-subject="DCC002"]')!.closest(".ml-row")!;
    const grip = row.querySelector<HTMLElement>(".ml-card-handle")!;

    document.elementFromPoint = (_x, y) => sections[Math.floor(y / 100)] ?? null;

    fireEvent.pointerDown(grip, { pointerType: "touch", pointerId: 1, isPrimary: true, clientX: 30, clientY: 250 });
    // Hover over closed 5º período (y = 450 -> index 4).
    fireEvent.pointerMove(window, { pointerType: "touch", pointerId: 1, isPrimary: true, clientX: 30, clientY: 450 });
    act(() => vi.advanceTimersByTime(500));
    expect(fifthToggle.getAttribute("aria-expanded")).toBe("true");
    // Still marked as where it will land.
    expect(sections[4]!.hasAttribute("data-over")).toBe(true);

    fireEvent.pointerUp(window, { pointerType: "touch", pointerId: 1, isPrimary: true, clientX: 30, clientY: 450 });
    expect(log.plan.semesters[0]).toEqual([]);
    expect(log.plan.semesters[2]).toEqual(["DCC003", "DCC002"]);

    fireEvent.click(screen.getByRole("button", { name: "Desfazer" }), { detail: 0 });
    expect(log.plan).toEqual(start);
  });

  test("cancels subject drag on pointercancel, second finger, Escape, resize, or drop outside", () => {
    const start = fakePlan({ semesters: [["DCC002"], ["DCC006"], ["DCC003"]] });
    const log = show(start);
    const { sections } = mockListRects();
    document.elementFromPoint = (_x, y) => (y >= 0 && y < 500 ? sections[Math.floor(y / 100)]! : null);

    const grip = () =>
      document
        .querySelector<HTMLElement>('[data-column="2"] [data-subject="DCC002"]')!
        .closest(".ml-row")!
        .querySelector<HTMLElement>(".ml-card-handle")!;

    // 1. pointercancel
    fireEvent.pointerDown(grip(), { pointerType: "touch", pointerId: 1, isPrimary: true, clientX: 30, clientY: 250 });
    fireEvent.pointerMove(window, { pointerType: "touch", pointerId: 1, isPrimary: true, clientX: 30, clientY: 450 });
    fireEvent.pointerCancel(window, { pointerType: "touch", pointerId: 1 });
    expect(log.saves).toBe(0);

    // 2. second finger
    fireEvent.pointerDown(grip(), { pointerType: "touch", pointerId: 2, isPrimary: true, clientX: 30, clientY: 250 });
    fireEvent.pointerMove(window, { pointerType: "touch", pointerId: 2, isPrimary: true, clientX: 30, clientY: 450 });
    fireEvent.pointerDown(window, { pointerType: "touch", pointerId: 3, isPrimary: false, clientX: 100, clientY: 250 });
    fireEvent.pointerUp(window, { pointerType: "touch", pointerId: 2, isPrimary: true, clientX: 30, clientY: 450 });
    expect(log.saves).toBe(0);

    // 3. Escape
    fireEvent.pointerDown(grip(), { pointerType: "touch", pointerId: 4, isPrimary: true, clientX: 30, clientY: 250 });
    fireEvent.pointerMove(window, { pointerType: "touch", pointerId: 4, isPrimary: true, clientX: 30, clientY: 450 });
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.pointerUp(window, { pointerType: "touch", pointerId: 4, isPrimary: true, clientX: 30, clientY: 450 });
    expect(log.saves).toBe(0);

    // 4. the screen turns
    const width = window.innerWidth;
    fireEvent.pointerDown(grip(), { pointerType: "touch", pointerId: 6, isPrimary: true, clientX: 30, clientY: 250 });
    fireEvent.pointerMove(window, { pointerType: "touch", pointerId: 6, isPrimary: true, clientX: 30, clientY: 450 });
    vi.stubGlobal("innerWidth", width + 200);
    fireEvent(window, new Event("resize"));
    fireEvent.pointerUp(window, { pointerType: "touch", pointerId: 6, isPrimary: true, clientX: 30, clientY: 450 });
    vi.stubGlobal("innerWidth", width);
    expect(log.saves).toBe(0);
    expect(document.querySelector(".ml-lift, [data-over], [data-dragging]")).toBeNull();

    // 5. drop outside list
    fireEvent.pointerDown(grip(), { pointerType: "touch", pointerId: 5, isPrimary: true, clientX: 30, clientY: 250 });
    fireEvent.pointerMove(window, { pointerType: "touch", pointerId: 5, isPrimary: true, clientX: 30, clientY: 650 });
    fireEvent.pointerUp(window, { pointerType: "touch", pointerId: 5, isPrimary: true, clientX: 30, clientY: 650 });
    expect(log.saves).toBe(0);
  });

  test("drags a period by its handle vertically with touch and moves it", () => {
    const start = fakePlan({ semesters: [["DCC002"], ["DCC006"], ["DCC003"]] });
    const log = show(start);
    mockListRects();

    const handle = screen.getByRole("button", { name: "Mover o 3º período" });
    hold(handle, { pointerType: "touch", pointerId: 10, isPrimary: true, clientX: 30, clientY: 220 });
    fireEvent.pointerMove(window, { pointerType: "touch", pointerId: 10, isPrimary: true, clientX: 30, clientY: 450 });
    fireEvent.pointerUp(window, { pointerType: "touch", pointerId: 10, isPrimary: true, clientX: 30, clientY: 450 });

    expect(log.plan.semesters).toEqual([["DCC006"], ["DCC003"], ["DCC002"]]);
  });

  describe("the wait before a period can be dragged", () => {
    const at = (clientY: number, pointerId = 1) => ({ pointerType: "touch", pointerId, isPrimary: pointerId === 1, clientX: 30, clientY });
    const handle = () => screen.getByRole("button", { name: "Mover o 3º período" });
    const outline = () => document.querySelector(".hold:not(.leaving)");
    const lifted = () => document.querySelector(".ml-period[data-dragging]") !== null;
    const menu = () => screen.queryByRole("button", { name: "Mover para antes" });
    const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    });

    test("the outline is drawn, and only then the period is lifted", () => {
      show();
      fireEvent.pointerDown(handle(), at(220));
      expect(outline()!.closest("[data-column]")!.getAttribute("aria-label")).toBe("3º período");
      expect(outline()!.getAttribute("aria-hidden")).toBe("true");
      wait(HOLD_MS - 1);
      expect(outline()).not.toBeNull();
      expect(lifted()).toBe(false);
      wait(1);
      expect(outline()).toBeNull();
      expect(lifted()).toBe(true);
      fireEvent.pointerUp(window, at(220));
      expect(lifted()).toBe(false);
    });

    test.each([
      ["moving", () => fireEvent.pointerMove(window, at(450))],
      ["letting go", () => fireEvent.pointerUp(window, at(220))],
      ["pointercancel", () => fireEvent.pointerCancel(window, at(220))],
      ["a second finger", () => fireEvent.pointerDown(window, at(300, 2))],
      ["Escape", () => fireEvent.keyDown(window, { key: "Escape" })],
      ["another width", () => {
        vi.stubGlobal("innerWidth", window.innerWidth + 300);
        fireEvent(window, new Event("resize"));
      }],
    ])("%s too soon gives up", (_, giveUp) => {
      const log = show();
      mockListRects();
      fireEvent.pointerDown(handle(), at(220));
      wait(HOLD_MS / 2);
      giveUp();
      expect(outline()).toBeNull();
      wait(HOLD_MS);
      expect(document.querySelector(".hold")).toBeNull();
      expect(lifted()).toBe(false);
      fireEvent.pointerMove(window, at(450));
      fireEvent.pointerUp(window, at(450));
      expect(log.saves).toBe(0);
    });

    test("a finger that trembles does not give up", () => {
      show();
      fireEvent.pointerDown(handle(), at(220));
      fireEvent.pointerMove(window, at(225));
      wait(HOLD_MS);
      expect(lifted()).toBe(true);
      fireEvent.pointerUp(window, at(225));
    });

    test("a tap still opens the menu, and letting go after the wait does not", () => {
      show();
      fireEvent.pointerDown(handle(), at(220));
      wait(HOLD_MS);
      fireEvent.pointerUp(window, at(220));
      fireEvent.click(handle(), { detail: 1 });
      wait(HOLD_MS);
      expect(menu()).toBeNull();

      fireEvent.pointerDown(handle(), at(220));
      wait(100);
      fireEvent.pointerUp(window, at(220));
      fireEvent.click(handle(), { detail: 1 });
      expect(menu()).not.toBeNull();
    });

    test("a long press does not open the menu of the phone", () => {
      show();
      fireEvent.pointerDown(handle(), at(220));
      expect(fireEvent.contextMenu(handle())).toBe(false);
      fireEvent.pointerUp(window, at(220));
      expect(fireEvent.contextMenu(handle())).toBe(true);
    });
  });

  test("cancels a period drag on pointercancel, second finger, Escape or drop outside", () => {
    const log = show();
    mockListRects();
    const handle = screen.getByRole("button", { name: "Mover o 3º período" });
    const touch = { pointerType: "touch", pointerId: 1, isPrimary: true, clientX: 30 };
    const interruptions = [
      () => fireEvent.pointerCancel(window, touch),
      () => fireEvent.pointerDown(window, { ...touch, pointerId: 2, isPrimary: false }),
      () => fireEvent.keyDown(window, { key: "Escape" }),
      () => fireEvent.pointerMove(window, { ...touch, clientY: 900 }),
    ];
    for (const interrupt of interruptions) {
      hold(handle, { ...touch, clientY: 220 });
      fireEvent.pointerMove(window, { ...touch, clientY: 450 });
      interrupt();
      fireEvent.pointerUp(window, { ...touch, clientY: 900 });
      expect(log.saves).toBe(0);
      expect(document.querySelector("[data-over], [data-dragging]")).toBeNull();
    }
  });
});

test("what the mouse pointed at on the columns does not stay lit on the map", () => {
  localStorage.setItem("planejei.view", "map");
  narrow = false;
  show(fakePlan({ completed: [], past: [[], []], semesters: [["DCC003", "DCC005"]] }));
  fireEvent.pointerEnter(document.querySelector('[data-subject="DCC003"]')!, { pointerType: "mouse", buttons: 0 });
  expect(document.querySelector(".kard-ghost")).not.toBeNull();
  act(() => setMobile(true));
  fireEvent.click(document.querySelector('[data-subject="DCC005"]')!);
  expect(document.querySelector(".map-panel")!.textContent).not.toContain("Fora do plano");
});

test("the icons of a row have the size and the line of the ones on the board", () => {
  show(fakePlan({ completed: ["DCC003"], past: [["DCC003"]], semesters: [["DCC005"]] }));
  fireEvent.click(document.querySelector('[data-column="0"] .ml-toggle')!);
  expect(document.querySelector(".ml-card-text .kard-state svg")).not.toBeNull();
  // No arrow at the end: it would promise a list that opens in place.
  expect(document.querySelector(".ml-card > svg")).toBeNull();
  // jsdom does not load the style sheets.
  const css = readFileSync(join(import.meta.dirname, "board.css"), "utf8");
  expect(css).toMatch(/\.ml-card-text svg,[^{}]*\{[^}]*width: 20px;[^}]*fill: none;/);
  expect(css).toMatch(/\.ml-card \.warning \{/);
});

test("the pill of the switch is told which view is on", () => {
  show();
  const pill = () => screen.getByRole("group", { name: "Visão do plano" }).dataset.view;
  expect(pill()).toBe("list");
  fireEvent.click(screen.getByRole("button", { name: "Mapa" }));
  expect(pill()).toBe("map");
});
