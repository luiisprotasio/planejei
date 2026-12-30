import { act, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { setNarrowScreen } from "../test-setup.ts";
import { fakePlan } from "./sheetsFake.tsx";
import { durationOf, Undo, useUndoNote } from "./Undo.tsx";

const plan = fakePlan();
const onUndo = vi.fn();
const onExpire = vi.fn();
let api: ReturnType<typeof useUndoNote>;

function Harness({ quiet }: { quiet?: boolean }) {
  api = useUndoNote();
  return (
    <Undo
      stack={api.stack}
      quiet={quiet}
      onUndo={(note, byKeyboard) => {
        onUndo(note, byKeyboard);
        api.undone(note.id);
      }}
      onExpire={(note, reason) => {
        onExpire(note, reason);
        api.leave(note.id);
      }}
    />
  );
}

const say = (text: string) => act(() => api.say(text, plan));
const info = (text: string) => act(() => api.say(text));
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const cards = () => [...document.querySelectorAll<HTMLElement>(".toast-slot:not(.leaving) .undo")];
const texts = () => cards().map((card) => card.querySelector("p")!.textContent);
const stackBox = () => document.querySelector<HTMLElement>(".toasts")!;
const heard = () => document.querySelector("[data-announcer]")!.textContent;
const undoButton = () => screen.getByRole<HTMLButtonElement>("button", { name: "Desfazer" });
const noUndo = () => screen.queryByRole("button", { name: "Desfazer" }) === null;
const tap = () => fireEvent.click(undoButton(), { detail: 1 });

beforeEach(() => {
  vi.useFakeTimers();
  onUndo.mockClear();
  onExpire.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("notice duration", () => {
  test("computes 2 s + 60 ms per character, clamped between 3 s and 10 s", () => {
    expect(durationOf("Oi.", false)).toBe(3000);
    expect(durationOf("a".repeat(50), false)).toBe(5000);
    expect(durationOf("a".repeat(200), false)).toBe(10000);
  });

  test("uses at least 8 s when Desfazer is present, up to 10 s", () => {
    expect(durationOf("Tirei o 4º período.", true)).toBe(8000);
    expect(durationOf("a".repeat(120), true)).toBe(9200);
    expect(durationOf("a".repeat(200), true)).toBe(10000);
  });
});

describe("one notice", () => {
  // With large text the notice is cut and scrolls; the keyboard has to get there.
  test.each([
    ["does not fit", 192, "0"],
    ["fits", 96, null],
  ])("lets the keyboard reach a text that %s", (_, full, tabIndex) => {
    const size = [
      vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(full),
      vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(96),
    ];
    render(<Harness />);
    info("Cálculo I entrou no 4º período.");
    expect(cards()[0]!.querySelector("p")!.getAttribute("tabindex")).toBe(tabIndex);
    size.forEach((spy) => spy.mockRestore());
  });

  test("dismisses after the time of its text without Desfazer (3 s for a short one)", () => {
    render(<Harness />);
    info("Desfeito.");
    wait(2900);
    expect(onExpire).not.toHaveBeenCalled();
    wait(200);
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  test("pauses on hover and resumes from remaining time instead of restarting", () => {
    render(<Harness />);
    say("Tirei o 4º período.");
    wait(3000);
    fireEvent.pointerEnter(stackBox(), { pointerType: "mouse" });
    expect(cards()[0]!.classList.contains("undo-paused")).toBe(true);
    wait(10000);
    expect(onExpire).not.toHaveBeenCalled();
    fireEvent.pointerLeave(stackBox(), { pointerType: "mouse" });
    expect(cards()[0]!.classList.contains("undo-paused")).toBe(false);
    wait(4500);
    expect(onExpire).not.toHaveBeenCalled();
    wait(600);
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  test("pauses on keyboard focus and resumes from remaining time on blur", () => {
    render(<Harness />);
    say("Tirei o 4º período.");
    wait(2000);
    act(() => undoButton().focus());
    expect(cards()[0]!.classList.contains("undo-paused")).toBe(true);
    wait(10000);
    expect(onExpire).not.toHaveBeenCalled();
    act(() => undoButton().blur());
    wait(5500);
    expect(onExpire).not.toHaveBeenCalled();
    wait(600);
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  test("blurring Desfazer while the timer is already running does not restart it", () => {
    const query = Element.prototype.querySelector;
    // Focus that came with a mouse click does not match :focus-visible, so the timer runs.
    vi.spyOn(Element.prototype, "querySelector").mockImplementation(function (this: Element, selector: string) {
      return selector === ":focus-visible" ? null : query.call(this, selector);
    });
    render(<Harness />);
    say("Tirei o 4º período.");
    act(() => undoButton().focus());
    wait(5000);
    act(() => undoButton().blur());
    wait(3200);
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  test("pauses while the tab is hidden", () => {
    let isHidden = false;
    vi.spyOn(document, "hidden", "get").mockImplementation(() => isHidden);
    const visibility = (hidden: boolean) => {
      isHidden = hidden;
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
    };
    render(<Harness />);
    say("Tirei o 4º período.");
    wait(3000);
    visibility(true);
    expect(cards()[0]!.classList.contains("undo-paused")).toBe(true);
    wait(15000);
    expect(onExpire).not.toHaveBeenCalled();
    visibility(false);
    wait(4500);
    expect(onExpire).not.toHaveBeenCalled();
    wait(600);
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  test("close button × closes without calling onUndo", () => {
    render(<Harness />);
    say("Tirei o 4º período.");
    fireEvent.click(screen.getByRole("button", { name: "Fechar aviso" }));
    expect(onUndo).not.toHaveBeenCalled();
    expect(onExpire).toHaveBeenCalledWith(expect.objectContaining({ text: "Tirei o 4º período." }), "close");
  });

  test("ignores pointer clicks on Desfazer during the first 300 ms, while keyboard works at once", () => {
    render(<Harness />);
    say("Tirei o 4º período.");
    wait(150);
    tap();
    expect(onUndo).not.toHaveBeenCalled();
    fireEvent.click(undoButton(), { detail: 0 });
    expect(onUndo).toHaveBeenCalledWith(expect.anything(), true);
  });

  test("a held Enter does not undo one change after another", () => {
    render(<Harness />);
    say("Tirei o 4º período.");
    // A prevented keydown means no click from the browser.
    expect(fireEvent.keyDown(undoButton(), { key: "Enter", repeat: true })).toBe(false);
    expect(fireEvent.keyDown(undoButton(), { key: "Enter" })).toBe(true);
  });

  test("stays inert during the 320 ms exit and then leaves the page", () => {
    render(<Harness />);
    say("Tirei o 4º período.");
    const button = undoButton();
    fireEvent.click(screen.getByRole("button", { name: "Fechar aviso" }));
    const card = document.querySelector<HTMLElement>(".toast-slot.leaving .undo")!;
    expect(card.classList.contains("undo-leaving")).toBe(true);
    expect(card.querySelector(".undo-actions")!.hasAttribute("inert")).toBe(true);
    expect(card.querySelector(".undo-actions")!.getAttribute("aria-hidden")).toBe("true");
    expect(noUndo()).toBe(true);
    fireEvent.click(button);
    expect(onUndo).not.toHaveBeenCalled();
    wait(200);
    expect(document.querySelector(".toast-slot")).not.toBeNull();
    wait(150);
    expect(document.querySelector(".toast-slot")).toBeNull();
  });
});

describe("stacked notices", () => {
  const three = () => {
    say("Um.");
    say("Dois.");
    say("Três.");
  };

  test("three changes show three notices, the newest at the bottom and only it with Desfazer", () => {
    render(<Harness />);
    three();
    expect(texts()).toEqual(["Um.", "Dois.", "Três."]);
    expect(cards().map((card) => card.querySelector(".undo-action") !== null)).toEqual([false, false, true]);
    expect(undoButton().closest(".undo")).toBe(cards()[2]);
    expect(document.getElementById(undoButton().getAttribute("aria-describedby")!)!.textContent).toBe("Três.");
    expect(screen.getAllByRole("button", { name: "Fechar aviso" })).toHaveLength(3);
  });

  test("on a phone there are two, also after the screen turns narrow", () => {
    setNarrowScreen(true);
    render(<Harness />);
    three();
    expect(texts()).toEqual(["Dois.", "Três."]);
    act(() => setNarrowScreen(false));
    say("Quatro.");
    expect(texts()).toEqual(["Dois.", "Três.", "Quatro."]);
    act(() => setNarrowScreen(true));
    expect(texts()).toEqual(["Três.", "Quatro."]);
  });

  test("a screen reader hears only the newest, from one live region", () => {
    render(<Harness />);
    three();
    expect(document.querySelectorAll("[aria-live]")).toHaveLength(1);
    expect(heard()).toBe("Três.");
    act(() => api.hush());
    expect(heard()).toBe("");
    expect(texts()).toHaveLength(3);
  });

  test("the one that gets Desfazer has 8 s again, and the double tap stops at one", () => {
    render(<Harness />);
    three();
    wait(7000);
    tap();
    tap();
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(texts()).toEqual(["Um.", "Dois."]);
    expect(undoButton().closest(".undo")).toBe(cards()[1]);
    expect(cards()[1]!.querySelector<HTMLElement>(".undo-bar")!.style.animationDelay).toBe("");
    wait(400);
    tap();
    expect(onUndo).toHaveBeenCalledTimes(2);
    wait(7900);
    expect(texts()).toContain("Um.");
    wait(200);
    expect(texts()).not.toContain("Um.");
  });

  test("each runs its own time, and the newest running out takes Desfazer from the others", () => {
    render(<Harness />);
    say("Um aviso bem mais comprido, para durar mais do que os outros. ".repeat(3));
    say("Dois.");
    wait(8100);
    expect(texts()).toHaveLength(1);
    expect(noUndo()).toBe(true);
  });

  test("focus on one stops the time of all", () => {
    render(<Harness />);
    three();
    act(() => undoButton().focus());
    expect(cards().every((card) => card.classList.contains("undo-paused"))).toBe(true);
    wait(20000);
    expect(texts()).toHaveLength(3);
  });

  test("the bar of each keeps its time after a redraw and after a window covers it", () => {
    const { rerender } = render(<Harness />);
    say("Um.");
    wait(1000);
    say("Dois.");
    wait(2000);
    const delays = () => cards().map((card) => card.querySelector<HTMLElement>(".undo-bar")!.style.animationDelay);
    rerender(<Harness />);
    expect(delays()).toEqual(["", ""]);
    rerender(<Harness quiet />);
    expect(cards()).toHaveLength(0);
    rerender(<Harness />);
    expect(delays()).toEqual(["-3000ms", "-2000ms"]);
  });

  test("hides the older ones that would pass a third of the screen, never the newest", () => {
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(100);
    const height = vi.spyOn(window, "innerHeight", "get").mockReturnValue(740);
    render(<Harness />);
    three();
    const crowded = () =>
      [...document.querySelectorAll(".toast-slot")].map((slot) => slot.hasAttribute("data-crowded"));
    expect(crowded()).toEqual([true, false, false]);
    height.mockReturnValue(200);
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(crowded()).toEqual([true, true, false]);
  });

  test("measures again when a card changes size, as when the window that holds it opens", () => {
    const observed = new Map<Element, () => void>();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        changed: () => void;
        constructor(changed: () => void) {
          this.changed = changed;
        }
        observe(card: Element) {
          observed.set(card, this.changed);
        }
        disconnect() {}
      },
    );
    // A closed dialog has no layout.
    const size = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(0);
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(740);
    render(<Harness />);
    three();
    expect(document.querySelectorAll("[data-crowded]")).toHaveLength(0);
    size.mockReturnValue(160);
    act(() => observed.get(cards().at(-1)!)!());
    expect(document.querySelectorAll("[data-crowded]")).toHaveLength(2);
    vi.unstubAllGlobals();
  });
});

describe("the look of the stack", () => {
  const css = readFileSync(join(import.meta.dirname, "board.css"), "utf8");
  const [before, motion] = css.split("@media (prefers-reduced-motion: no-preference)") as [string, string];

  test("who arrives and who leaves move the others only for those who accept motion", () => {
    expect(before).not.toMatch(/\.toast-slot[^{]*\{[^}]*transition/);
    expect(motion).toMatch(/\.toast-slot \{[^}]*transition: grid-template-rows/);
    expect(motion).toMatch(/\.toast-slot\.leaving \{[^}]*grid-template-rows: 0fr/);
    expect(motion).toMatch(/@starting-style \{[^@]*\.toast-slot \{[^}]*grid-template-rows: 0fr/);
  });

  test("a long notice never takes more than a third of the screen by itself", () => {
    expect(css).toMatch(/\.toasts \.undo p \{[^}]*max-height:[^;}]*100dvh \/ 3[^}]*\}/);
    expect(css).toMatch(/\.toasts \.undo p \{[^}]*overflow-y: auto/);
  });
});
