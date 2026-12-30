import { act, render, screen } from "@testing-library/react";
import { StrictMode, useRef } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { App } from "./App.tsx";
import { useScreen } from "./screen.ts";
import { fakeAnimations, preferReducedMotion, removeFakeAnimations, type Call } from "./subjects/motionFake.ts";

let calls: Call[];

beforeEach(() => {
  vi.useFakeTimers();
  calls = fakeAnimations();
  // The line of the menu moves too, and Header.test.tsx looks at it.
  const fake = Element.prototype.animate;
  Element.prototype.animate = function (this: Element, ...args) {
    return this.closest("header") ? (undefined as unknown as Animation) : fake.apply(this, args);
  };
  // The value of styles.css, which jsdom does not load.
  document.documentElement.style.setProperty("--screen", "480ms");
});

afterEach(() => {
  removeFakeAnimations();
  vi.useRealTimers();
});

const heading = () => screen.getByRole("heading", { level: 1 }).textContent;
const wait = (time: number) => act(() => vi.advanceTimersByTime(time));

function goTo(hash: string) {
  act(() => {
    location.hash = hash;
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
}

test("the old screen leaves in 220 ms and the new one enters in 480 ms", () => {
  render(<App />);
  expect(calls).toHaveLength(0);
  document.documentElement.scrollTop = 300;
  const link = screen.getByRole("link", { name: "Montar meu plano" });
  link.focus();

  goTo("#/plano");
  // The menu and the title answer at once. The rest waits for the new screen.
  expect(screen.getByRole("link", { current: "page" }).textContent).toBe("Meu plano");
  expect(document.title).toBe("Meu plano | Planejei");
  expect(heading()).toBe("E o próximo semestre?");
  expect(document.activeElement).toBe(link);
  expect(document.documentElement.scrollTop).toBe(300);
  expect(calls.map(({ target }) => target)).toEqual([...screen.getByRole("main").children]);
  expect(calls[0]!.options).toMatchObject({ duration: 220, fill: "forwards" });
  expect(calls[0]!.keyframes).toEqual([{ opacity: 0, translate: "-20px 0" }]);

  wait(219);
  expect(heading()).toBe("E o próximo semestre?");
  calls.length = 0;
  wait(1);
  expect(heading()).toBe("Qual é o seu curso?");
  expect(document.activeElement).toBe(screen.getByRole("main"));
  expect(document.documentElement.scrollTop).toBe(0);
  expect(calls.map(({ target }) => target)).toEqual([...screen.getByRole("main").children]);
  // Never "forwards": what enters ends visible by itself.
  expect(calls[0]!.options).toMatchObject({ duration: 480, fill: "backwards" });
  expect(calls[0]!.keyframes[0]).toEqual({ opacity: 0, translate: "28px 0" });
});

test("goes to the other side on the way back", () => {
  location.hash = "#/plano";
  render(<App />);
  goTo("#/");
  expect(calls[0]!.keyframes).toEqual([{ opacity: 0, translate: "20px 0" }]);
  calls.length = 0;
  wait(220);
  expect(calls[0]!.keyframes[0]).toEqual({ opacity: 0, translate: "-28px 0" });
});

test("fast changes end in the last one, without starting the time again", () => {
  render(<App />);
  goTo("#/plano");
  wait(150);
  goTo("#/consulta");
  wait(70);
  expect(heading()).toBe("Consulta");
  expect(document.title).toBe("Consulta | Planejei");
  wait(2000);
  expect(heading()).toBe("Consulta");
});

test("going back before the old screen leaves keeps it, with the focus and the scroll of a change", () => {
  render(<App />);
  document.documentElement.scrollTop = 300;
  goTo("#/plano");
  const leaving = [...calls];
  wait(100);
  goTo("#/");
  expect(leaving.every(({ animation }) => animation.cancel.mock.calls.length === 1)).toBe(true);
  expect(heading()).toBe("E o próximo semestre?");
  expect(document.title).toBe("Planejei");
  expect(document.activeElement).toBe(screen.getByRole("main"));
  expect(document.documentElement.scrollTop).toBe(0);
  wait(2000);
  expect(heading()).toBe("E o próximo semestre?");
});

test("with reduced motion the screens only fade", () => {
  preferReducedMotion();
  render(<App />);
  goTo("#/plano");
  wait(220);
  expect(heading()).toBe("Qual é o seu curso?");
  expect(calls.length).toBeGreaterThan(1);
  expect(JSON.stringify(calls.map(({ keyframes }) => keyframes))).not.toContain("translate");
});

test.each([
  ["at once", 0],
  ["when the new one enters", 1],
])("a failure %s still changes the screen, the focus and the scroll", (_, working) => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  render(<App />);
  expect(screen.getByRole("main").children).toHaveLength(1);
  const fake = Element.prototype.animate;
  Element.prototype.animate = function (this: Element, ...args) {
    if (calls.length >= working) throw new Error("no motion");
    return fake.apply(this, args);
  };
  document.documentElement.scrollTop = 300;
  goTo("#/plano");
  wait(220);
  expect(error).toHaveBeenCalled();
  expect(heading()).toBe("Qual é o seu curso?");
  expect(document.activeElement).toBe(screen.getByRole("main"));
  expect(document.documentElement.scrollTop).toBe(0);
  expect(calls.every(({ animation }) => animation.cancel.mock.calls.length > 0)).toBe(true);
});

test("a failure halfway through a screen with two blocks still changes it, and stops the block that moved", () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const onArrive = vi.fn();
  function Steps({ step }: { step: string }) {
    const box = useRef<HTMLElement>(null);
    const shown = useScreen(box, step, ["one", "two"], onArrive);
    return (
      <section ref={box}>
        <h1>{shown}</h1>
        <p>Second block</p>
      </section>
    );
  }
  const { rerender } = render(<Steps step="one" />);
  const fake = Element.prototype.animate;
  Element.prototype.animate = function (this: Element, ...args) {
    if (calls.length >= 1) throw new Error("no motion");
    return fake.apply(this, args);
  };
  rerender(<Steps step="two" />);
  wait(220);
  expect(error).toHaveBeenCalled();
  expect(heading()).toBe("two");
  expect(onArrive).toHaveBeenCalledOnce();
  expect(calls).toHaveLength(1);
  expect(calls[0]!.animation.cancel).toHaveBeenCalled();
});

test("any box with steps can use it, even when the steps keep the same elements", () => {
  const onArrive = vi.fn();
  function Steps({ step }: { step: string }) {
    const box = useRef<HTMLElement>(null);
    const shown = useScreen(box, step, ["one", "two"], onArrive);
    return (
      <section ref={box}>
        <h1>{shown}</h1>
      </section>
    );
  }
  const { rerender } = render(<Steps step="one" />, { wrapper: StrictMode });
  expect(onArrive).not.toHaveBeenCalled();
  rerender(<Steps step="two" />);
  const [leaving] = calls;
  wait(220);
  expect(heading()).toBe("two");
  expect(onArrive).toHaveBeenCalledOnce();
  // The same h1 went out, so it has to be let go to be seen again.
  expect(leaving!.target).toBe(screen.getByRole("heading"));
  expect(leaving!.animation.cancel).toHaveBeenCalled();
});

describe("what stays between some steps", () => {
  const order = ["one", "two", "three", "end"] as const;
  type Step = (typeof order)[number];

  function Steps({ step }: { step: Step }) {
    const box = useRef<HTMLElement>(null);
    const shown = useScreen(box, step, order, () => {});
    return (
      <section ref={box}>
        {shown !== "end" && <hr data-stays="one two three" />}
        <h1>{shown}</h1>
      </section>
    );
  }

  const moved = () => calls.map(({ target }) => target.tagName);
  function start(step: Step) {
    const { rerender } = render(<Steps step={step} />);
    return (next: Step) => {
      calls.length = 0;
      rerender(<Steps step={next} />);
    };
  }

  test("does not move there and back, and is the same element", () => {
    const go = start("one");
    const element = screen.getByRole("separator");
    for (const next of ["two", "three", "two", "one"] as const) {
      go(next);
      wait(220);
      expect(heading()).toBe(next);
      expect(moved()).toEqual(["H1", "H1"]);
      expect(screen.getByRole("separator")).toBe(element);
    }
  });

  test("leaves with the rest to where it is not, and enters with the rest on the way back", () => {
    const go = start("three");
    go("end");
    expect(moved()).toEqual(["HR", "H1"]);
    wait(220);
    expect(screen.queryByRole("separator")).toBeNull();
    go("three");
    wait(220);
    expect(moved()).toEqual(["H1", "HR", "H1"]);
  });

  test("another choice in the middle still makes it leave, in the time that is left", () => {
    const go = start("two");
    go("three");
    wait(150);
    expect(moved()).toEqual(["H1"]);
    go("end");
    expect(moved()).toEqual(["HR"]);
    expect(calls[0]!.options.duration).toBeCloseTo(70);
    wait(70);
    expect(heading()).toBe("end");
  });

  test("enters again when it was already leaving", () => {
    const go = start("three");
    go("end");
    wait(100);
    go("two");
    wait(120);
    expect(heading()).toBe("two");
    expect(moved()).toEqual(["HR", "H1"]);
  });
});
