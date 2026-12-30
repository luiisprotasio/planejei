import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Header } from "./Header.tsx";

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
