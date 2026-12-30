import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Plan } from "../../../../shared/types.ts";
import { Board } from "../Board.tsx";
import { fake, fakePlan } from "../sheetsFake.tsx";

beforeEach(() => {
  localStorage.setItem("planejei.view", "map");
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("max-width: 600px"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

function show(start: Plan) {
  const log = { plan: start, saves: 0 };
  function Host() {
    const [plan, setPlan] = useState(start);
    return (
      <Board
        catalog={fake}
        profiles={[]}
        theme="light"
        plan={plan}
        onPlanChange={(next) => {
          log.plan = next;
          log.saves += 1;
          setPlan(next);
        }}
      />
    );
  }
  render(<Host />);
  return log;
}

const period = (name: string) => screen.getByRole("region", { name });
const cell = (name: RegExp) => screen.getByRole("button", { name });
const panel = () => document.querySelector<HTMLElement>(".map-panel");
const lit = () => [...document.querySelectorAll<HTMLElement>(".map-cell.path")].map(({ dataset }) => dataset.subject);

describe("PlanMap", () => {
  test("shows every period in order, the empty ones too, and marks the current", () => {
    show(fakePlan({ semesters: [["DCC002"], [], ["DCC003"]] }));
    expect([...document.querySelectorAll(".map-period")].map((each) => each.getAttribute("aria-label"))).toEqual([
      "1º período",
      "2º período",
      "3º período",
      "4º período",
      "5º período",
    ]);
    expect(within(period("3º período")).getByRole("heading").textContent).toContain("agora");
    expect(period("4º período").textContent).toContain("Sem matérias");
  });

  test("each button says name, code, period and whether it was passed", () => {
    show(fakePlan({ semesters: [["DCC002"]] }));
    expect(cell(/^Programação, DCC001, 1º período, cursada$/)).toBeTruthy();
    expect(cell(/^Estruturas de Dados, DCC002, 3º período$/)).toBeTruthy();
  });

  test("a tap lights what comes before and after, and says what it needs and opens", () => {
    const log = show(fakePlan({ semesters: [["DCC002"], ["DCC003", "DCC005"]] }));
    fireEvent.click(cell(/^Estruturas de Dados/));
    expect(lit()).toEqual(["DCC001", "DCC002", "DCC003"]);
    expect(panel()!.textContent).toContain("DCC002 · 60 h · 3º período");
    expect(panel()!.textContent).toContain("Precisa de Programação.");
    expect(panel()!.textContent).toContain("Libera Algoritmos.");
    expect(cell(/^Estruturas de Dados/).getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(cell(/^Estruturas de Dados/));
    expect(panel()).toBeNull();
    expect(lit()).toEqual([]);
    expect(log.saves).toBe(0);
  });

  test("closes with Esc, giving the focus back to the subject, and with a tap outside", () => {
    show(fakePlan({ semesters: [["DCC002"]] }));
    fireEvent.click(cell(/^Estruturas de Dados/));
    const open = screen.getByRole("button", { name: "Ver matéria" });
    open.focus();
    fireEvent.keyDown(open, { key: "Escape" });
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(cell(/^Estruturas de Dados/));

    fireEvent.click(cell(/^Estruturas de Dados/));
    fireEvent.click(document.querySelector(".map-name")!);
    expect(panel()).not.toBeNull();
    fireEvent.click(document.querySelector(".board-course")!);
    expect(panel()).toBeNull();
  });

  test("an unknown prerequisite is not published, and none is none", () => {
    show(fakePlan({ semesters: [["DCC004", "DCC005"]] }));
    fireEvent.click(cell(/^Sem Dados/));
    expect(panel()!.textContent).toMatch(/não publicado/);
    expect(panel()!.textContent).not.toMatch(/Não pede/);
    expect(panel()!.textContent).toContain("carga não publicada");
    fireEvent.click(cell(/^Redes/));
    expect(panel()!.textContent).toContain("Não pede pré-requisito.");
  });

  test("says which prerequisites are out of the plan, all the way back", () => {
    show(fakePlan({ completed: [], past: [[], []], semesters: [["DCC003"]] }));
    fireEvent.click(cell(/^Algoritmos/));
    expect(panel()!.textContent).toMatch(/Fora do plano: .*Programação/);
    expect(panel()!.textContent).toMatch(/Fora do plano: .*Estruturas de Dados/);
  });

  test("opens the card of the period that was tapped, for a repeated topic", () => {
    show(fakePlan({ semesters: [["DCC030"], ["DCC030"]] }));
    fireEvent.click(cell(/^Tópicos, DCC030, 4º período/));
    expect(panel()!.textContent).toContain("4º período");
    expect(cell(/^Tópicos, DCC030, 3º período/).getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: "Ver matéria" }));
    expect(within(screen.getByRole("dialog")).getByRole<HTMLSelectElement>("combobox").value).toBe("3");
  });

  test("does not break with an empty plan, a code out of the catalog or 17 periods", () => {
    show(fakePlan({ completed: [], past: [], currentPeriod: 1, semesters: [["XYZ"], ...Array.from({ length: 16 }, () => [])] }));
    expect(document.querySelectorAll(".map-period")).toHaveLength(17);
    fireEvent.click(document.querySelector('[data-subject="XYZ"]')!);
    expect(panel()!.textContent).toContain("Matéria fora do catálogo atual.");
  });
});
