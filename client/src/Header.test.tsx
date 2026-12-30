import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Header } from "./Header.tsx";
import type { Route } from "./route.ts";
import { fakeAnimations, preferReducedMotion, removeFakeAnimations } from "./subjects/motionFake.ts";

function setNarrow(matches: boolean) {
  vi.stubGlobal("matchMedia", () => ({
    matches,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Header", () => {
  it("renders the GitHub icon link right before the theme toggle with no visible text", () => {
    setNarrow(false);
    render(<Header route="home" theme="light" onToggleTheme={() => {}} />);

    const github = screen.getByRole("link", {
      name: "Relatar problema ou sugerir (abre no GitHub em outra aba)",
    });
    expect(github.textContent).toBe("");
    expect(github.getAttribute("href")).toBe("https://github.com/luiisprotasio/planejei/issues/new/choose");
    expect(github.getAttribute("target")).toBe("_blank");
    expect(github.getAttribute("rel")).toBe("noopener noreferrer");
    expect(github.getAttribute("title")).toBe("Relatar problema ou sugerir");
    expect(github.classList.contains("header-icon")).toBe(true);
    expect(github.classList.contains("theme-toggle")).toBe(false);

    const svg = github.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute("aria-hidden")).toBe("true");

    const themeBtn = screen.getByRole("button", { name: "Usar tema escuro" });
    expect(themeBtn.classList.contains("header-icon")).toBe(true);
    expect(themeBtn.classList.contains("theme-toggle")).toBe(true);
    // GitHub link comes immediately before the theme toggle in DOM / keyboard order.
    expect(github.nextElementSibling).toBe(themeBtn);
  });

  it("keeps the GitHub link before the theme toggle in narrow layout, before nav in keyboard order", () => {
    setNarrow(true);
    render(<Header route="plan" theme="dark" onToggleTheme={() => {}} />);

    const controls = [...screen.getByRole("banner").querySelectorAll("a, button")];
    const labels = controls.map((el) => el.getAttribute("aria-label") ?? el.textContent?.trim());
    expect(labels).toEqual([
      "Planejei, início",
      "Relatar problema ou sugerir (abre no GitHub em outra aba)",
      "Usar tema claro",
      "Consulta",
      "Meu plano",
    ]);
  });
});

describe("the line under the current link", () => {
  const page = (route: Route) => <Header route={route} theme="light" onToggleTheme={() => {}} />;
  const link = (name: string) => screen.getByRole("link", { name });
  const at = (element: HTMLElement, left: number, width: number) =>
    vi.spyOn(element, "getBoundingClientRect").mockReturnValue(new DOMRect(left, 0, width, 44));

  afterEach(removeFakeAnimations);

  it("slides from the previous link to the new one", () => {
    setNarrow(false);
    const calls = fakeAnimations();
    const { rerender } = render(page("subjects"));
    expect(calls).toEqual([]);
    at(link("Consulta"), 10, 60);
    at(link("Meu plano"), 100, 80);

    rerender(page("plan"));
    expect(calls).toHaveLength(1);
    expect(calls[0]!.target).toBe(link("Meu plano"));
    expect(calls[0]!.keyframes).toEqual([
      { translate: "-90px 0px", scale: "0.75 1" },
      { translate: "0px 0px", scale: "1 1" },
    ]);
    expect(calls[0]!.options.pseudoElement).toBe("::after");
  });

  it("leaves from where it is when the screen changes again on the way", () => {
    setNarrow(false);
    const calls = fakeAnimations();
    const { rerender } = render(page("subjects"));
    at(link("Consulta"), 10, 60);
    at(link("Meu plano"), 100, 80);
    rerender(page("plan"));
    Object.assign(calls[0]!.animation, { playState: "running" });
    const real = window.getComputedStyle;
    vi.stubGlobal("getComputedStyle", (element: Element, pseudo?: string) =>
      pseudo ? { translate: "-45px", scale: "0.875 1" } : real(element),
    );

    rerender(page("subjects"));
    // It was at 55, with 70 of width.
    expect(calls[1]!.keyframes[0]).toEqual({ translate: "45px 0px", scale: `${70 / 60} 1` });
    expect(calls[0]!.animation.cancel).toHaveBeenCalled();
  });

  it("grows when it comes from the first screen, and stops when it goes back there", () => {
    setNarrow(false);
    const calls = fakeAnimations();
    const { rerender } = render(page("home"));
    rerender(page("plan"));
    expect(calls[0]!.keyframes[0]).toEqual({ translate: "0px 0px", scale: "0 1" });
    rerender(page("home"));
    expect(calls).toHaveLength(1);
    expect(calls[0]!.animation.cancel).toHaveBeenCalled();
  });

  it("does not move for who prefers less motion", () => {
    preferReducedMotion();
    const calls = fakeAnimations();
    const { rerender } = render(page("subjects"));
    rerender(page("plan"));
    expect(calls).toEqual([]);
  });
});
