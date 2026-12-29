import { fireEvent, render, screen, within } from "@testing-library/react";
import { StrictMode } from "react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { createPlan } from "../../../shared/plan.ts";
import type { Plan } from "../../../shared/types.ts";
import { App } from "../App.tsx";
import { catalog, profiles } from "../data.ts";
import { PlanPage } from "./PlanPage.tsx";

// The real one is still empty; this one adds a subject, to check what PlanPage passes to it.
vi.mock("./Suggestions.tsx", () => ({
  Suggestions: ({ onAdd }: { onAdd(code: string, semester: number): void }) => (
    <button onClick={() => onAdd("DCC206", 0)}>Adicionar sugestão</button>
  ),
}));

const KEY = "planejei.plan";
const BACKUP = "planejei.plan.backup";
const NO_COPY =
  "Não consegui ler o plano salvo nem guardar uma cópia. Não apaguei o antigo, mas criar outro plano ocupa o lugar dele.";
const UNREADABLE = "Não consegui ler o plano salvo. Guardei uma cópia e comecei outro.";
const NOT_SAVING = "Este navegador não está salvando o plano. Ele some quando você fechar a página.";
const OUTDATED = "O currículo deste plano não está mais no catálogo. Não apaguei nada: o plano continua guardado.";

const setup = { course: "bsi", version: "2024", pathway: "01", profiles: ["data-ai"], currentPeriod: 4 };
const plan = createPlan(catalog, setup);
const saved = () => JSON.parse(localStorage.getItem(KEY)!) as Plan;
const button = (name: string) => screen.getByRole("button", { name });
const inSetup = () => screen.queryByRole("button", { name: "Criar meu plano" }) !== null;

function create(period = "4") {
  fireEvent.change(screen.getByRole("spinbutton"), { target: { value: period } });
  fireEvent.click(button("Criar meu plano"));
}

beforeEach(() => {
  location.hash = "#/plano";
});

test("shows one scene of the mascot during the setup, in the version of the theme", () => {
  const { container } = render(<App />);
  const scenes = () => [...container.querySelectorAll("main img")].map((img) => img.getAttribute("src"));
  expect(scenes()).toEqual([expect.stringContaining("no-comeco-light")]);
  fireEvent.click(button("Usar tema escuro"));
  expect(scenes()).toEqual([expect.stringContaining("no-comeco-dark")]);
});

describe("saved plan", () => {
  test("creates, saves and keeps the plan after reloading", () => {
    const first = render(<App />);
    create();
    expect(saved().completed).toHaveLength(15);
    expect(screen.getByText("15 matérias cursadas")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 }));
    const before = localStorage.getItem(KEY);
    first.unmount();

    render(<App />);
    expect(inSetup()).toBe(false);
    expect(screen.getByText("15 matérias cursadas")).toBeTruthy();
    expect(localStorage.getItem(KEY)).toBe(before);
    expect(screen.queryByText(NOT_SAVING)).toBeNull();
  });

  test.each([null, JSON.stringify(plan), JSON.stringify({ ...plan, course: "gone" })])(
    "opening the site writes nothing (%#)",
    (raw) => {
      if (raw) localStorage.setItem(KEY, raw);
      const write = vi.spyOn(Storage.prototype, "setItem");
      const remove = vi.spyOn(Storage.prototype, "removeItem");
      for (const hash of ["#/", "#/plano", "#/materias"]) {
        location.hash = hash;
        render(<App />).unmount();
      }
      expect(write).not.toHaveBeenCalled();
      expect(remove).not.toHaveBeenCalled();
      expect(localStorage.getItem(KEY)).toBe(raw);
    },
  );

  test("the home screen opens with the course and the areas of the plan", () => {
    localStorage.setItem(KEY, JSON.stringify({ ...plan, profiles: ["data-ai", "gone"] }));
    location.hash = "#/";
    render(<App />);
    expect(screen.getByRole<HTMLSelectElement>("combobox").value).toBe("bsi");
    expect(screen.getAllByRole("button", { pressed: true }).map(({ textContent }) => textContent)).toContain("Dados e IA");
    expect(screen.getByText("Escolha até duas.")).toBeTruthy();
  });
});

test("a suggestion goes to the semester and is saved", () => {
  localStorage.setItem(KEY, JSON.stringify(plan));
  render(<App />);
  fireEvent.click(button("Adicionar sugestão"));
  expect(saved()).toEqual({ ...plan, semesters: [["DCC206"]] });
});

describe("unreadable plan", () => {
  test("warns, keeps a copy and starts another, also in strict mode", () => {
    localStorage.setItem(KEY, "{broken");
    render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
    expect(screen.getByText(UNREADABLE)).toBeTruthy();
    expect(localStorage.getItem(BACKUP)).toBe("{broken");
    create();
    expect(screen.queryByText(UNREADABLE)).toBeNull();
    expect(saved().currentPeriod).toBe(4);
    expect(localStorage.getItem(BACKUP)).toBe("{broken");
  });

  test("stays untouched when the copy fails, until there is a new plan", () => {
    localStorage.setItem(KEY, "{broken");
    const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    render(<App />);
    fireEvent.change(screen.getByRole("combobox", { name: "Seu curso" }), { target: { value: "bec" } });
    create("0");
    expect(screen.getByText(NO_COPY)).toBeTruthy();
    expect(localStorage.getItem(KEY)).toBe("{broken");

    full.mockRestore();
    expect(localStorage.getItem(KEY)).toBe("{broken");
    create();
    expect(saved().course).toBe("bec");
  });
});

describe("browser that does not save", () => {
  test("warns before the plan when the storage is blocked, and still creates it", () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    render(<App />);
    expect(screen.getByText(NOT_SAVING)).toBeTruthy();
    create();
    expect(screen.getByText("15 matérias cursadas")).toBeTruthy();
    expect(screen.getByText(NOT_SAVING)).toBeTruthy();
  });

  test("warns when the storage is full", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    render(<App />);
    expect(screen.queryByText(NOT_SAVING)).toBeNull();
    create();
    expect(screen.getByText("15 matérias cursadas")).toBeTruthy();
    expect(screen.getByText(NOT_SAVING)).toBeTruthy();
  });
});

describe("plan that left the catalog", () => {
  test.each([{ course: "gone" }, { version: "1999" }, { pathway: "99" }])("%o warns and keeps it", (change) => {
    const raw = JSON.stringify({ ...plan, ...change });
    localStorage.setItem(KEY, raw);
    render(<App />);
    expect(screen.getByText(OUTDATED)).toBeTruthy();
    expect(inSetup()).toBe(false);
    expect(localStorage.getItem(KEY)).toBe(raw);

    fireEvent.click(button("Recomeçar"));
    fireEvent.click(button("Apagar e recomeçar"));
    expect(inSetup()).toBe(true);
    expect(screen.queryByText(OUTDATED)).toBeNull();
  });
});

describe("starting over", () => {
  test("asks first, and canceling changes nothing", () => {
    const raw = JSON.stringify({ ...plan, semesters: [["DCC206"], []] });
    localStorage.setItem(KEY, raw);
    render(<App />);
    expect(screen.queryByRole("dialog")).toBeNull();
    button("Recomeçar").focus();
    fireEvent.click(button("Recomeçar"));
    const dialog = screen.getByRole("dialog", { name: "Apagar este plano?" });
    expect(localStorage.getItem(KEY)).toBe(raw);
    fireEvent.click(within(dialog).getByRole("button", { name: "Manter meu plano" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(button("Recomeçar"));
    expect(inSetup()).toBe(false);
    expect(localStorage.getItem(KEY)).toBe(raw);
  });

  test("confirming erases the plan and opens the setup with the same course", () => {
    localStorage.setItem(KEY, JSON.stringify(plan));
    render(<App />);
    fireEvent.click(button("Recomeçar"));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(button("Apagar e recomeçar"));
    expect(localStorage.getItem(KEY)).toBeNull();
    // Still in the page, closed, so it can fade out.
    expect(dialog.isConnected).toBe(true);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("button", { name: "Recomeçar" })).toBeNull();
    expect(screen.getByRole<HTMLSelectElement>("combobox", { name: "Seu curso" }).value).toBe("bsi");
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 }));
  });
});

describe("summary", () => {
  const show = (shown: Plan, from = catalog) =>
    render(
      <PlanPage
        catalog={from}
        profiles={profiles}
        theme="light"
        draft={{ course: "bsi", profiles: [] }}
        plan={shown}
        recovered={false}
        saving
        onPlanChange={() => {}}
      />,
    );

  test("shows the course, the period and how many semesters fit", () => {
    show(plan);
    expect(screen.getByRole("heading", { level: 2, name: "Sistemas de Informação" })).toBeTruthy();
    expect(screen.getByText("4º período", { selector: "dd" })).toBeTruthy();
    expect(screen.getByText("Dados e IA")).toBeTruthy();
    expect(screen.getByText("Até 12, contando o atual")).toBeTruthy();
  });

  test("warns when the limit is not known", () => {
    const copy = structuredClone(catalog);
    copy.courses.find(({ id }) => id === "bsi")!.versions[0]!.maxSemesters = null;
    show(plan, copy);
    expect(
      screen.getByText("Não encontrei o máximo de semestres deste curso. Confira com o colegiado."),
    ).toBeTruthy();
  });

  test.each([
    [[], "Nenhuma matéria cursada"],
    [["DCC221"], "1 matéria cursada"],
  ])("counts %j", (completed, text) => {
    show({ ...plan, completed });
    expect(screen.getByText(text)).toBeTruthy();
  });
});
