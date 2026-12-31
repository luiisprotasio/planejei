import { act, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { App } from "./App.tsx";
import { fakeAnimations, preferReducedMotion, removeFakeAnimations, type Call } from "./subjects/motionFake.ts";

let calls: Call[];

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  // As index.html leaves it, or theme.ts would have a timer of its own.
  document.documentElement.dataset.theme = "light";
  calls = fakeAnimations();
  document.documentElement.style.setProperty("--screen", "480ms");
});

afterEach(() => {
  removeFakeAnimations();
  vi.useRealTimers();
});

const cover = () => document.querySelector(".intro");
const wait = (time: number) => act(() => vi.advanceTimersByTime(time));
const callsOn = (selector: string) => calls.filter(({ target }) => target.matches(selector));
const finishLogo = () => act(() => callsOn(".intro-logo").at(-1)!.animation.onfinish?.());
/** The logo arrives at the header, and gives its place to the one there. */
function land() {
  finishLogo();
  finishLogo();
}

function resizeTo(width: number, height: number) {
  Object.assign(window, { innerWidth: width, innerHeight: height });
  fireEvent(window, new Event("resize"));
}

function goTo(hash: string) {
  act(() => {
    location.hash = hash;
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
}

describe("when it plays", () => {
  test("once in the visit, not on the way back nor after a reload", () => {
    const first = render(<App />, { wrapper: StrictMode });
    expect(cover()).toBeTruthy();
    wait(2150);
    land();
    expect(cover()).toBeNull();

    goTo("#/materias");
    wait(220);
    goTo("#/");
    wait(220);
    expect(cover()).toBeNull();
    first.unmount();
    render(<App />);
    expect(cover()).toBeNull();
  });

  test("not again when the page reloads in the middle of it", () => {
    render(<App />).unmount();
    render(<App />);
    expect(cover()).toBeNull();
  });

  test.each(["#/plano", "#/materias"])("not for who enters by %s, even at the first screen later", (hash) => {
    location.hash = hash;
    const first = render(<App />);
    expect(cover()).toBeNull();
    goTo("#/");
    wait(220);
    expect(cover()).toBeNull();
    first.unmount();
    render(<App />);
    expect(cover()).toBeNull();
  });

  test("not with reduced motion", () => {
    preferReducedMotion();
    render(<App />);
    expect(cover()).toBeNull();
    expect(calls).toHaveLength(0);
  });

  test("again when the storage is blocked, and the site works", () => {
    vi.spyOn(window, "sessionStorage", "get").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    render(<App />).unmount();
    render(<App />);
    expect(cover()).toBeTruthy();
    fireEvent.click(cover()!);
    expect(cover()).toBeNull();
  });
});

describe("while it plays", () => {
  test("the site is ready below, for screen readers and the keyboard", () => {
    render(<App />);
    expect(cover()!.getAttribute("aria-hidden")).toBe("true");
    expect(cover()!.querySelector("a, button, [tabindex]")).toBeNull();
    expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
    expect(document.activeElement).toBe(document.body);
    expect(document.querySelector("[inert]")).toBeNull();
  });

  test("it goes on when only the height changes, as when an installed app opens on the phone", () => {
    render(<App />);
    wait(400);
    resizeTo(innerWidth, innerHeight - 48);
    expect(cover()).toBeTruthy();
    wait(1750);
    land();
    expect(cover()).toBeNull();
  });

  test("the text enters with the logo on its way, and is not cut when the logo arrives", () => {
    render(<App />);
    expect(callsOn("main *")).toHaveLength(0);
    wait(2150);
    const text = callsOn("main *");
    expect(text[0]!.target).toBe(screen.getByRole("heading", { level: 1 }));
    expect(text[0]!.options).toMatchObject({ delay: 300, duration: 480, fill: "backwards" });
    land();
    expect(text.some(({ animation }) => animation.cancel.mock.calls.length > 0)).toBe(false);
    // The opening without the logo would come after it.
    expect(screen.getByRole("main").hasAttribute("data-entering")).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("skipping", () => {
  const skips: [string, () => void][] = [
    ["a click", () => fireEvent.click(cover()!)],
    ["a key", () => fireEvent.keyDown(document.body, { key: "Escape" })],
    ["a scroll", () => fireEvent.scroll(window)],
    ["another window width", () => resizeTo(innerWidth + 1, innerHeight)],
  ];

  test.each(skips)("%s ends it at once, in any part", (_, skip) => {
    for (const time of [0, 1300, 2300]) {
      sessionStorage.clear();
      calls.length = 0;
      const { unmount } = render(<App />);
      wait(time);
      skip();
      expect(cover()).toBeNull();
      expect(callsOn("main *").every(({ animation }) => animation.cancel.mock.calls.length > 0)).toBe(true);
      expect(vi.getTimerCount()).toBe(0);
      unmount();
    }
  });

  test("the browser going to another screen ends it at once, and the screen comes in", () => {
    for (const time of [0, 1300, 2300]) {
      sessionStorage.clear();
      location.hash = "";
      const { unmount } = render(<App />);
      wait(time);
      goTo("#/materias");
      expect(cover()).toBeNull();
      wait(220);
      expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Consulta");
      unmount();
    }
  });

  test("a touch waits for its end, so it does not reach what is below", () => {
    render(<App />);
    fireEvent.pointerDown(cover()!);
    fireEvent.pointerUp(cover()!);
    expect(cover()).toBeTruthy();
    fireEvent.click(cover()!);
    expect(cover()).toBeNull();
    expect(location.hash).toBe("");
  });

  test("Enter and space only skip, and Tab goes on to the site", () => {
    for (const [key, goesOn] of [["Enter", false], [" ", false], ["Tab", true]] as const) {
      sessionStorage.clear();
      const { unmount } = render(<App />);
      expect(fireEvent.keyDown(document.body, { key })).toBe(goesOn);
      expect(cover()).toBeNull();
      // From here on the keys are of the site.
      expect(fireEvent.keyDown(document.body, { key })).toBe(true);
      unmount();
    }
  });
});

describe("when the motion fails", () => {
  test("the site appears, wherever the failure is", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const complete = render(<App />);
    wait(2150);
    land();
    const total = calls.length;
    complete.unmount();
    expect(total).toBeGreaterThan(10);

    const fake = Element.prototype.animate;
    for (let working = 0; working < total; working++) {
      sessionStorage.clear();
      calls.length = 0;
      error.mockClear();
      Element.prototype.animate = function (this: Element, ...args) {
        if (calls.length >= working) throw new Error("no motion");
        return fake.apply(this, args);
      };
      const { unmount } = render(<App />);
      wait(2150);
      if (cover()) finishLogo();
      expect(cover()).toBeNull();
      expect(error).toHaveBeenCalled();
      expect(callsOn("main *").every(({ animation }) => animation.cancel.mock.calls.length > 0)).toBe(true);
      expect(vi.getTimerCount()).toBe(0);
      unmount();
    }
  });

  test("the site appears in a browser without element.animate", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    delete (Element.prototype as Partial<Element>).animate;
    render(<App />);
    expect(cover()).toBeNull();
  });

  test("the site appears even if no animation ever ends", () => {
    render(<App />);
    wait(4000);
    expect(cover()).toBeNull();
  });
});
