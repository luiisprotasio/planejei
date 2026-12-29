import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { durationOf, Undo, type Note } from "./Undo.tsx";
import { fakePlan } from "./sheetsFake.tsx";

const plan = fakePlan();

function makeNote(overrides: Partial<Note> = {}): Note {
  return {
    id: 1,
    text: "Tirei o 4º período.",
    visible: true,
    before: plan,
    ...overrides,
  };
}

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

describe("Undo notice behavior", () => {
  test("dismisses after text-based duration without Desfazer (3 s for short text)", () => {
    vi.useFakeTimers();
    const onExpire = vi.fn();
    render(<Undo note={makeNote({ text: "Desfeito.", before: undefined })} onUndo={() => {}} onExpire={onExpire} />);
    act(() => vi.advanceTimersByTime(2900));
    expect(onExpire).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(200));
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  test("pauses on hover and resumes from remaining time instead of restarting", () => {
    vi.useFakeTimers();
    const onExpire = vi.fn();
    const { container } = render(<Undo note={makeNote()} onUndo={() => {}} onExpire={onExpire} />);
    const box = container.querySelector(".undo")!;
    const bar = container.querySelector<HTMLElement>(".undo-bar");
    expect(bar).toBeTruthy();

    // Run 3000 ms of 8000 ms -> 5000 ms remaining.
    act(() => vi.advanceTimersByTime(3000));
    fireEvent.pointerEnter(box, { pointerType: "mouse" });
    expect(box.classList.contains("undo-paused")).toBe(true);

    // Stay hovered for 10 s: must not expire.
    act(() => vi.advanceTimersByTime(10000));
    expect(onExpire).not.toHaveBeenCalled();

    // Leave: should resume with 5000 ms remaining, NOT 8000 ms.
    fireEvent.pointerLeave(box, { pointerType: "mouse" });
    expect(box.classList.contains("undo-paused")).toBe(false);
    act(() => vi.advanceTimersByTime(4500));
    expect(onExpire).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(600));
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  test("pauses on keyboard focus and resumes from remaining time on blur", () => {
    vi.useFakeTimers();
    const onExpire = vi.fn();
    const { container } = render(<Undo note={makeNote()} onUndo={() => {}} onExpire={onExpire} />);
    const box = container.querySelector(".undo")!;
    const undoBtn = screen.getByRole("button", { name: "Desfazer" });

    act(() => vi.advanceTimersByTime(2000));
    undoBtn.focus();
    fireEvent.focus(undoBtn);
    expect(box.classList.contains("undo-paused")).toBe(true);

    act(() => vi.advanceTimersByTime(10000));
    expect(onExpire).not.toHaveBeenCalled();

    undoBtn.blur();
    fireEvent.blur(undoBtn);
    expect(box.classList.contains("undo-paused")).toBe(false);
    // 6000 ms remaining.
    act(() => vi.advanceTimersByTime(5500));
    expect(onExpire).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(600));
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  test("close button × closes without calling onUndo", () => {
    const onUndo = vi.fn();
    const onExpire = vi.fn();
    render(<Undo note={makeNote()} onUndo={onUndo} onExpire={onExpire} />);
    fireEvent.click(screen.getByRole("button", { name: "Fechar aviso" }));
    expect(onUndo).not.toHaveBeenCalled();
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  test("a new notice replaces the previous one immediately with its own timer", () => {
    vi.useFakeTimers();
    const onExpire = vi.fn();
    const { rerender, container } = render(
      <Undo note={makeNote({ id: 1, text: "Primeiro aviso." })} onUndo={() => {}} onExpire={onExpire} />,
    );
    act(() => vi.advanceTimersByTime(5000));
    rerender(<Undo note={makeNote({ id: 2, text: "Segundo aviso." })} onUndo={() => {}} onExpire={onExpire} />);

    expect(container.querySelectorAll(".undo")).toHaveLength(1);
    expect(screen.getByText("Segundo aviso.")).toBeTruthy();
    expect(screen.queryByText("Primeiro aviso.")).toBeNull();

    // 4000 ms later (9000 ms from first, 4000 ms from second): still alive!
    act(() => vi.advanceTimersByTime(4000));
    expect(onExpire).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(4100));
    expect(onExpire).toHaveBeenCalledTimes(1);
    expect(onExpire).toHaveBeenLastCalledWith(expect.objectContaining({ id: 2 }), "timeout");
  });

  test("keeps buttons present and inert during the 320 ms exit, blocks Desfazer, and unmounts them after", () => {
    vi.useFakeTimers();
    const onUndo = vi.fn();
    const note = makeNote();
    const { rerender, container } = render(<Undo note={note} onUndo={onUndo} onExpire={() => {}} />);

    // Transition to leaving (as expire() does: visible false, before undefined).
    rerender(<Undo note={{ ...note, visible: false, before: undefined }} onUndo={onUndo} onExpire={() => {}} />);

    const box = container.querySelector(".undo")!;
    expect(box.classList.contains("undo-leaving")).toBe(true);
    const actions = container.querySelector<HTMLElement>(".undo-actions");
    expect(actions).toBeTruthy();
    expect(actions!.hasAttribute("inert")).toBe(true);
    expect(actions!.getAttribute("aria-hidden")).toBe("true");
    const undoBtn = actions!.querySelector<HTMLButtonElement>(".undo-action")!;
    const closeBtn = actions!.querySelector<HTMLButtonElement>(".undo-close")!;
    expect(undoBtn).toBeTruthy();
    expect(closeBtn).toBeTruthy();
    expect(container.querySelector(".undo-bar")).toBeTruthy();

    // Hidden from accessibility tree and cannot trigger onUndo during exit.
    expect(screen.queryByRole("button", { name: "Desfazer" })).toBeNull();
    fireEvent.click(undoBtn);
    expect(onUndo).not.toHaveBeenCalled();

    // Still present mid-exit, then removed from DOM after 320 ms.
    act(() => vi.advanceTimersByTime(200));
    expect(container.querySelector(".undo-actions")).toBeTruthy();
    act(() => vi.advanceTimersByTime(150));
    expect(container.querySelector(".undo-actions")).toBeNull();
    expect(container.querySelector(".undo-bar")).toBeNull();
    expect(box.classList.contains("undo-quiet")).toBe(true);
  });

  test("ignores pointer clicks on Desfazer during the first 300 ms, while keyboard works immediately", () => {
    vi.useFakeTimers();
    const onUndo = vi.fn();
    render(<Undo note={makeNote()} onUndo={onUndo} onExpire={() => {}} />);
    const undoBtn = screen.getByRole("button", { name: "Desfazer" });

    // Pointer click at 150 ms is ignored (accidental second tap).
    act(() => vi.advanceTimersByTime(150));
    fireEvent.click(undoBtn, { detail: 1 });
    expect(onUndo).not.toHaveBeenCalled();

    // Keyboard (detail: 0) works even inside 300 ms.
    fireEvent.click(undoBtn, { detail: 0 });
    expect(onUndo).toHaveBeenCalledTimes(1);

    // Pointer click after 300 ms works.
    act(() => vi.advanceTimersByTime(200));
    fireEvent.click(undoBtn, { detail: 1 });
    expect(onUndo).toHaveBeenCalledTimes(2);
  });

  test("pauses timer and bar when tab is hidden and resumes from remaining time when visible again", () => {
    vi.useFakeTimers();
    const onExpire = vi.fn();
    let isHidden = false;
    const hiddenSpy = vi.spyOn(document, "hidden", "get").mockImplementation(() => isHidden);
    try {
      const { container } = render(<Undo note={makeNote()} onUndo={() => {}} onExpire={onExpire} />);
      const box = container.querySelector(".undo")!;

      // 3000 ms elapsed -> 5000 ms remaining.
      act(() => vi.advanceTimersByTime(3000));
      isHidden = true;
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(box.classList.contains("undo-paused")).toBe(true);

      // Hidden for 15 s: must not expire.
      act(() => vi.advanceTimersByTime(15000));
      expect(onExpire).not.toHaveBeenCalled();

      // Visible again: resumes for remaining 5000 ms.
      isHidden = false;
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(box.classList.contains("undo-paused")).toBe(false);
      act(() => vi.advanceTimersByTime(4500));
      expect(onExpire).not.toHaveBeenCalled();
      act(() => vi.advanceTimersByTime(600));
      expect(onExpire).toHaveBeenCalledTimes(1);
    } finally {
      hiddenSpy.mockRestore();
    }
  });

  test("blurring Desfazer while the timer is already running does not restart the timer", () => {
    vi.useFakeTimers();
    const onExpire = vi.fn();
    const query = Element.prototype.querySelector;
    // Simulate mouse focus (activeElement is Desfazer, but :focus-visible is false so timer runs).
    const spy = vi.spyOn(Element.prototype, "querySelector").mockImplementation(function (this: Element, selector: string) {
      if (selector === ":focus-visible") return null;
      return query.call(this, selector);
    });
    try {
      render(<Undo note={makeNote()} onUndo={() => {}} onExpire={onExpire} />);
      const undoBtn = screen.getByRole("button", { name: "Desfazer" });
      undoBtn.focus();

      // 5 s elapsed out of 8 s -> 3 s remaining.
      act(() => vi.advanceTimersByTime(5000));
      // Clicking outside blurs Desfazer: must NOT restart to 8 s!
      undoBtn.blur();
      fireEvent.blur(undoBtn);

      act(() => vi.advanceTimersByTime(3200));
      expect(onExpire).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });

  test("keeps animationDelay fixed across re-renders and hover while the notice is visible", () => {
    vi.useFakeTimers();
    const note = makeNote();
    const clock = { current: { id: note.id, total: 8000, remaining: 8000, runningSince: null as number | null } };
    const { container, rerender } = render(<Undo note={note} clock={clock} onUndo={() => {}} />);
    const bar = () => container.querySelector<HTMLElement>(".undo-bar")!;
    expect(bar().style.animationDelay).toBe("");

    // 3 s pass, then board re-renders (e.g. clicking "+") and user hovers the notice:
    // animationDelay must stay fixed so the running CSS bar does not jump ahead.
    act(() => vi.advanceTimersByTime(3000));
    rerender(<Undo note={note} clock={clock} onUndo={() => {}} />);
    expect(bar().style.animationDelay).toBe("");

    fireEvent.pointerEnter(container.querySelector(".undo")!, { pointerType: "mouse" });
    expect(bar().style.animationDelay).toBe("");
  });
});
