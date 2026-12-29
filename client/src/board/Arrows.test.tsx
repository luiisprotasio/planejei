import { render } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Arrows } from "./Arrows.tsx";
import type { Link } from "./arrows.ts";

let observers: FakeResizeObserver[] = [];
class FakeResizeObserver {
  observed = new Set<Element>();
  callback: () => void;
  constructor(callback: () => void) {
    this.callback = callback;
    observers.push(this);
  }
  observe(element: Element) {
    this.observed.add(element);
  }
  disconnect() {
    this.observed.clear();
  }
}
const resize = () => observers.filter((o) => o.observed.size > 0).forEach((o) => o.callback());

/** jsdom has no layout: each element says where it is in data attributes. */
const layout = {
  offsetLeft: "x",
  offsetTop: "y",
  offsetWidth: "w",
  offsetHeight: "h",
} as const;
let fonts: EventTarget;

beforeEach(() => {
  observers = [];
  fonts = new EventTarget();
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  Object.defineProperty(document, "fonts", { configurable: true, value: fonts });
  for (const [property, key] of Object.entries(layout)) {
    Object.defineProperty(HTMLElement.prototype, property, {
      configurable: true,
      get(this: HTMLElement) {
        return Number(this.dataset[key] ?? 0);
      },
    });
  }
  Object.defineProperty(HTMLElement.prototype, "offsetParent", {
    configurable: true,
    get(this: HTMLElement) {
      return this.parentElement;
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  for (const property of [...Object.keys(layout), "offsetParent"]) {
    delete (HTMLElement.prototype as unknown as Record<string, unknown>)[property];
  }
  delete (document as unknown as Record<string, unknown>).fonts;
});

const place = (x: number, y: number) => ({ "data-x": x, "data-y": y, "data-w": 100, "data-h": 40 });

function Board(props: { links: Link[]; codes?: string[]; w?: number; h?: number }) {
  const board = useRef<HTMLDivElement>(null);
  const codes = props.codes ?? ["A", "B", "C"];
  return (
    <div ref={board} data-testid="board" data-x={500} data-y={300} data-w={props.w ?? 2366} data-h={props.h ?? 700}>
      <Arrows board={board} links={props.links} />
      {codes.map((code, index) => (
        <section key={code} data-x={index * 160} data-y={10}>
          <button data-subject={code} {...place(10, 20)}>
            {code}
          </button>
        </section>
      ))}
    </div>
  );
}

const links: Link[] = [
  { from: "A", to: "B", late: false },
  { from: "C", to: "B", late: true },
];
const drawn = () => [...document.querySelectorAll<SVGPathElement>(".arrows .link")];
const svg = () => document.querySelector("svg.arrows")!;
const card = (code: string) => document.querySelector<HTMLElement>(`[data-subject="${code}"]`)!;

describe("Arrows", () => {
  it("draws between the cards, relative to the board content", () => {
    render(<Board links={links} />);
    expect(drawn().map((path) => path.getAttribute("d"))).toEqual([
      "M110 50C140 50 140 44 167 44",
      "M330 50C290 50 310 56 273 56",
    ]);
  });

  it("ignores how far the board is scrolled", () => {
    render(<Board links={links} />);
    const before = drawn().map((path) => path.getAttribute("d"));
    const board = document.querySelector<HTMLElement>('[data-testid="board"]')!;
    board.scrollLeft = 200;
    resize();
    expect(drawn().map((path) => path.getAttribute("d"))).toEqual(before);
  });

  it("uses the board layout size and ignores overflow from sliding cards", () => {
    vi.spyOn(Element.prototype, "scrollWidth", "get").mockReturnValue(2622);
    vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(850);
    render(<Board links={links} w={2366} h={700} />);
    expect(svg().getAttribute("width")).toBe("2366");
    expect(svg().getAttribute("height")).toBe("700");
  });

  it("stays out of screen readers", () => {
    render(<Board links={links} />);
    expect(svg().getAttribute("aria-hidden")).toBe("true");
  });

  it("dashes a late arrow and points it with its own head", () => {
    render(<Board links={links} />);
    const [ok, late] = drawn();
    expect(ok.classList.contains("late")).toBe(false);
    expect(late.classList.contains("late")).toBe(true);
    expect(late.getAttribute("marker-end")).not.toBe(ok.getAttribute("marker-end"));
    for (const path of [ok, late]) {
      const id = path.getAttribute("marker-end")!.match(/#([^"')]+)/)![1];
      expect(document.getElementById(id)?.tagName).toBe("marker");
    }
  });

  it("highlights the path in the same elements, so that they can fade", () => {
    const view = render(<Board links={links} />);
    expect(svg().classList.contains("some")).toBe(false);

    const before = drawn();
    view.rerender(<Board links={[{ ...links[0], on: true }, links[1]]} />);
    expect(svg().classList.contains("some")).toBe(true);
    expect(drawn().map((path) => path.classList.contains("on"))).toEqual([true, false]);
    expect(drawn()).toEqual(before);
    expect(drawn()[0]).toBe(before[0]);

    view.rerender(<Board links={[links[0]]} />);
    expect(svg().classList.contains("some")).toBe(false);
    expect(drawn()).toHaveLength(1);
  });

  it("does not dim anything when the only highlighted arrow is not on the board", () => {
    render(<Board links={[links[0], { from: "A", to: "gone", late: false, on: true }]} />);
    expect(svg().classList.contains("some")).toBe(false);
  });

  it("watches the board, its columns and its cards, and redraws when one changes size", () => {
    render(<Board links={links} />);
    const watched = observers.at(-1)!.observed;
    expect(watched.has(document.querySelector('[data-testid="board"]')!)).toBe(true);
    expect(watched.has(card("A"))).toBe(true);
    expect(watched.has(card("A").parentElement!)).toBe(true);
    expect(watched.has(svg())).toBe(false);

    card("B").dataset.h = "80";
    resize();
    expect(drawn()[0].getAttribute("d")).toBe("M110 50C140 50 140 64 167 64");
  });

  it("redraws when a font loads", () => {
    render(<Board links={links} />);
    card("B").dataset.y = "60";
    fonts.dispatchEvent(new Event("loadingdone"));
    expect(drawn()[0].getAttribute("d")).toBe("M110 50C140 50 140 84 167 84");
  });

  it("does not fail when a card is gone or hidden in the middle of a drawing", () => {
    const view = render(<Board links={links} />);
    card("C").remove();
    expect(resize).not.toThrow();
    expect(drawn()).toHaveLength(1);

    card("A").dataset.w = "0";
    card("A").dataset.h = "0";
    expect(resize).not.toThrow();
    expect(drawn()).toHaveLength(0);
    expect(() => view.unmount()).not.toThrow();
  });

  it("stops watching when it leaves", () => {
    const remove = vi.spyOn(fonts, "removeEventListener");
    render(<Board links={links} />).unmount();
    expect(observers.every((observer) => observer.observed.size === 0)).toBe(true);
    expect(remove).toHaveBeenCalledWith("loadingdone", expect.any(Function));
  });

  it("still draws in a browser without ResizeObserver or font events", () => {
    vi.stubGlobal("ResizeObserver", undefined);
    delete (document as unknown as Record<string, unknown>).fonts;
    render(<Board links={links} />);
    expect(drawn()).toHaveLength(2);
  });
});
