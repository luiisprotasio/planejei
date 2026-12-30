import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, test } from "vitest";
import { createPlan } from "../../shared/plan.ts";
import type { Plan } from "../../shared/types.ts";
import { App } from "./App.tsx";
import { catalog } from "./data.ts";
import { addManual, hasManual, withoutManual } from "./manual.ts";
import { planFromCsv, planToCsv } from "./planCsv.ts";

const KEY = "planejei.plan";
const start = createPlan(catalog, { course: "bmc", version: "2025", pathway: "01-07", profiles: [], currentPeriod: 2 });

const saved = () => JSON.parse(localStorage.getItem(KEY)!) as Plan;
const button = (name: string) => screen.getByRole("button", { name });
const field = (name: string) => screen.getByRole<HTMLInputElement>("textbox", { name });
const type = (input: HTMLElement, value: string) => fireEvent.change(input, { target: { value } });

beforeEach(() => {
  for (const code of Object.keys(catalog.subjects)) if (code.startsWith("Manual")) delete catalog.subjects[code];
  localStorage.setItem(KEY, JSON.stringify(start));
  location.hash = "#/plano";
});

function openForm(query: string) {
  fireEvent.click(button("Adicionar matéria ao 2º período"));
  type(screen.getByRole("searchbox"), query);
  fireEvent.click(button("Adicionar manualmente"));
}

test("a subject that is not found can be typed, counts in the plan and is not saved", () => {
  const { unmount } = render(<App />);
  openForm(" fermentação de Bebidas");
  expect(screen.getByRole("dialog").textContent).toContain(
    "Disciplina não incluída nesta versão. Quer adicionar manualmente? (Não ficará salvo nos próximos acessos)",
  );
  expect(document.activeElement).toBe(field("Nome da disciplina"));
  expect(field("Nome da disciplina").value).toBe("Fermentação de Bebidas");
  type(field("Carga em horas (opcional)"), "30");
  fireEvent.click(button("Adicionar ao 2º período"));
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Fechar" }));

  const card = document.querySelector('[data-subject="Manual 1"]')!;
  expect(card.textContent).toContain("Fermentação de Bebidas");
  expect(card.textContent).toContain("30 h · Núcleo Geral");
  expect(card.textContent).not.toContain("Matéria fora do catálogo");
  expect(saved().semesters).toEqual(start.semesters);

  unmount();
  render(<App />);
  expect(document.querySelector('[data-subject="Manual 1"]')).toBeNull();
});

test("the form refuses an empty name and hours that are not a whole number", () => {
  render(<App />);
  openForm("zzz");
  type(field("Nome da disciplina"), "  ");
  fireEvent.click(button("Adicionar ao 2º período"));
  expect(screen.getByText("Escreva o nome da disciplina.")).toBeTruthy();
  type(field("Nome da disciplina"), "Química do vinho");
  for (const hours of ["0", "-1", "1.5", "abc", "1000"]) {
    type(field("Carga em horas (opcional)"), hours);
    fireEvent.click(button("Adicionar ao 2º período"));
    expect(screen.getByText(/Use um número inteiro de 1 a 999/)).toBeTruthy();
    expect(document.activeElement).toBe(field("Carga em horas (opcional)"));
  }
  expect(document.querySelector('[data-subject^="Manual"]')).toBeNull();
});

test("what was typed leaves every list of the saved plan and of the CSV", () => {
  const code = addManual(catalog, "Cerveja; artesanal", null);
  expect(addManual(catalog, "Outra", 60)).not.toBe(code);
  const plan: Plan = {
    ...start,
    completed: [...start.completed, code],
    past: [[...start.completed, code]],
    semesters: [[code, "UNI001"], [code]],
  };
  const clean = { ...plan, completed: start.completed, past: [start.completed], semesters: [["UNI001"], []] };
  expect(hasManual(plan)).toBe(true);
  expect(withoutManual(plan)).toEqual(clean);
  expect(hasManual(clean)).toBe(false);
  const csv = planToCsv(catalog, plan);
  expect(csv).not.toContain("Cerveja");
  expect(planFromCsv(catalog, csv)).toEqual({ plan: clean });
});
