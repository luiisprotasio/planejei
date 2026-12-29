import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import indexHtml from "../index.html?raw";
import { App } from "./App.tsx";
import { setNarrowScreen, setSystemDark } from "./test-setup.ts";

const theme = () => document.documentElement.dataset.theme;
const heading = () => screen.getByRole("heading", { level: 1 }).textContent;

function goTo(hash: string) {
  act(() => {
    location.hash = hash;
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
}

function blockStorage() {
  vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
    throw new DOMException("blocked", "SecurityError");
  });
}

describe("routes", () => {
  test.each([
    ["", "O curso inteiro num só plano."],
    ["#/", "O curso inteiro num só plano."],
    ["#/plano", "Meu plano"],
    ["#/materias", "Matérias"],
    ["#/nao-existe", "O curso inteiro num só plano."],
    ["#constructor", "O curso inteiro num só plano."],
  ])("%s opens its screen", (hash, title) => {
    location.hash = hash;
    render(<App />);
    expect(heading()).toBe(title);
  });

  test("follows the address and marks the current menu item", () => {
    render(<App />);
    const menu = within(screen.getByRole("navigation", { name: "Principal" }));
    expect(menu.queryByRole("link", { current: "page" })).toBeNull();

    goTo("#/materias");
    expect(heading()).toBe("Matérias");
    expect(document.title).toBe("Matérias | Planejei");
    expect(menu.getByRole("link", { current: "page" }).textContent).toBe("Matérias");

    goTo("#/plano");
    expect(heading()).toBe("Meu plano");
    expect(menu.getByRole("link", { current: "page" }).textContent).toBe("Meu plano");
  });

  test("goes back to the previous screen with the browser history", async () => {
    render(<App />);
    location.hash = "#/materias";
    await screen.findByRole("heading", { level: 1, name: "Matérias" });
    location.hash = "#/plano";
    await screen.findByRole("heading", { level: 1, name: "Meu plano" });
    history.back();
    await screen.findByRole("heading", { level: 1, name: "Matérias" });
  });

  test("moves focus to the new screen, but not on the first load", () => {
    render(<App />);
    expect(document.activeElement).toBe(document.body);
    goTo("#/plano");
    expect(document.activeElement).toBe(screen.getByRole("main"));
  });
});

describe("theme", () => {
  test("follows the system, even when it changes with the site open", () => {
    setSystemDark(true);
    render(<App />);
    expect(theme()).toBe("dark");
    act(() => setSystemDark(false));
    expect(theme()).toBe("light");
  });

  test("keeps the choice after reopening, over the system", () => {
    const first = render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Usar tema escuro" }));
    expect(theme()).toBe("dark");
    expect(screen.getByRole("button", { name: "Usar tema claro" })).toBeTruthy();
    first.unmount();

    render(<App />);
    expect(theme()).toBe("dark");
  });

  test("ignores an invalid saved value", () => {
    localStorage.setItem("planejei.theme", "purple");
    render(<App />);
    expect(theme()).toBe("light");
  });

  test("still changes when localStorage is blocked", () => {
    blockStorage();
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Usar tema escuro" }));
    expect(theme()).toBe("dark");
  });
});

describe("theme before React", () => {
  const script = /<script>([\s\S]*?)<\/script>/.exec(indexHtml)?.[1] ?? "throw new Error('no script')";
  const run = () => new Function(script)();

  test("uses the system, then the saved choice", () => {
    setSystemDark(true);
    run();
    expect(theme()).toBe("dark");
    localStorage.setItem("planejei.theme", "light");
    run();
    expect(theme()).toBe("light");
  });

  test("ignores an invalid saved value", () => {
    localStorage.setItem("planejei.theme", "purple");
    run();
    expect(theme()).toBe("light");
  });

  test("uses the system when localStorage is blocked", () => {
    blockStorage();
    setSystemDark(true);
    run();
    expect(theme()).toBe("dark");
  });
});

test("keeps the keyboard order equal to the screen order at each width", () => {
  render(<App />);
  const header = within(screen.getByRole("banner"));
  const order = () =>
    [...screen.getByRole("banner").querySelectorAll("a, button")].map(
      (control) => control.getAttribute("aria-label") ?? control.textContent,
    );
  expect(order()).toEqual(["Planejei, início", "Matérias", "Meu plano", "Usar tema escuro"]);
  expect(header.getByText("para cursos da UFMG")).toBeTruthy();

  act(() => setNarrowScreen(true));
  expect(order()).toEqual(["Planejei, início", "Usar tema escuro", "Matérias", "Meu plano"]);
  expect(header.queryByText("para cursos da UFMG")).toBeNull();
});

test("shows the fixed texts and nothing from the next version", () => {
  render(<App />);
  expect(screen.getByText("para cursos da UFMG")).toBeTruthy();
  expect(screen.getByText("Projeto independente, sem vínculo oficial com a UFMG.")).toBeTruthy();
  expect(screen.queryByText("Entrar")).toBeNull();
  expect(screen.queryByText("Conectar minha IA")).toBeNull();
});
