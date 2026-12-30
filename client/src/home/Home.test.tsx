import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { startPlan } from "../../../shared/plan.ts";
import { App } from "../App.tsx";
import { catalog } from "../data.ts";

describe("opening", () => {
  test("starts the text with UFMG", () => {
    render(<App />);
    expect(screen.getByText(/^Veja as matérias do seu curso na UFMG/)).toBeTruthy();
  });

  test("shows one scene of the mascot, in the version of the theme", () => {
    const { container } = render(<App />);
    const scenes = () => [...container.querySelectorAll("main img")].map((img) => img.getAttribute("src"));
    expect(scenes()).toEqual([expect.stringContaining("no-boas-vindas-light")]);
    fireEvent.click(screen.getByRole("button", { name: "Usar tema escuro" }));
    expect(scenes()).toEqual([expect.stringContaining("no-boas-vindas-dark")]);
  });

  test("comes in only when the page opens, not on the way back", async () => {
    render(<App />);
    // The same condition as in styles.css.
    const opens = () => screen.getByRole("heading", { level: 1 }).matches("main:not([data-entering]) .opening-text > *");
    expect(opens()).toBe(true);

    fireEvent.click(screen.getByRole("link", { name: "Montar meu plano" }));
    await screen.findByRole("heading", { level: 1, name: "Qual é o seu curso?" });
    fireEvent.click(screen.getByRole("link", { name: "Planejei, início" }));
    await screen.findByRole("heading", { level: 1, name: "O curso inteiro num só plano." });
    expect(opens()).toBe(false);
  });
});

test("the footer credits the author, with a link to GitHub", () => {
  render(<App />);
  const footer = within(screen.getByRole("contentinfo"));
  expect(footer.getByText(/^developed by/).textContent).toBe("developed by luiisprotasio");
  expect(footer.getByRole("link", { name: "luiisprotasio" }).getAttribute("href")).toBe("https://github.com/luiisprotasio");
});

describe("the way to the plan", () => {
  const main = () => within(screen.getByRole("main"));

  test("is a single button, and nothing is asked here", () => {
    render(<App />);
    expect(main().getAllByRole("link").map(({ textContent }) => textContent)).toEqual(["Montar meu plano"]);
    expect(main().queryByRole("combobox")).toBeNull();
    expect(main().getAllByRole("heading")).toHaveLength(1);
  });

  test("opens the plan that already exists", () => {
    const setup = { course: "bsi", version: "2024", pathway: "01", profiles: [], currentPeriod: 4 };
    localStorage.setItem("planejei.plan", JSON.stringify(startPlan(catalog, setup, [])));
    render(<App />);
    expect(main().getAllByRole("link").map(({ textContent }) => textContent)).toEqual(["Abrir meu plano"]);
  });
});
