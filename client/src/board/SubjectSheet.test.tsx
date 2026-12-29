import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Plan } from "../../../shared/types.ts";
import { board, fake, fakePathway, fakePlan } from "./sheetsFake.tsx";
import { SubjectSheet } from "./SubjectSheet.tsx";

function open(code: string, column: number, plan: Plan = fakePlan()) {
  const host = board(plan, (props) => (
    <SubjectSheet {...props} catalog={fake} pathway={fakePathway} code={code} column={column} />
  ));
  render(host.element);
  const opener = screen.getByRole("button", { name: "Abrir" });
  opener.focus();
  fireEvent.click(opener);
  return { log: host.log, opener };
}

const dialog = () => screen.getByRole("dialog");
/** The text of the definition under a term. */
const fact = (term: string) => screen.getByText(term, { selector: "dt" }).nextElementSibling!.textContent;
const done = () => screen.getByRole<HTMLInputElement>("checkbox", { name: "Já cursei" });
const period = () => screen.getByRole<HTMLSelectElement>("combobox", { name: "Período" });

describe("SubjectSheet", () => {
  it("shows name, code, hours, kind, prerequisites, what it unlocks, offer and syllabus", () => {
    open("DCC001", 0);
    expect(screen.getByRole("dialog", { name: "Programação" })).toBeTruthy();
    expect(dialog().textContent).toContain("DCC001 · 60 h · obrigatória do 1º");
    expect(fact("Pré-requisitos")).toBe("Nenhum");
    const unlocks = fact("Ela libera")!;
    expect(unlocks).toContain("DCC002 Estruturas de Dados");
    expect(unlocks).toContain("DCC006 Sistemas");
    expect(unlocks).toContain("DCC003 Algoritmos");
    expect(unlocks).toContain("obrigatória");
    expect(fact("Última oferta encontrada")).toBe("2026/1");
    expect(fact("Ementa")).toContain("Variáveis e funções.");
    const link = screen.getByRole("link", { name: "Abrir o documento com a ementa" });
    expect(link.getAttribute("href")).toBe("https://example.edu/ppc.pdf");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener");
  });

  it("says what is not published: hours, syllabus and prerequisite", () => {
    open("DCC004", 2);
    expect(dialog().textContent).toContain("DCC004 · carga não publicada · optativa");
    expect(fact("Pré-requisitos")).toContain("Pré-requisitos não publicados. Confira no SIGA.");
    expect(fact("Ementa")).toBe("Não publicada.");
    expect(screen.queryByRole("link")).toBeNull();
    expect(fact("Ela libera")).toContain("Nenhum pré-requisito publicado cita esta matéria.");
    expect(fact("Última oferta encontrada")).toBe("Não apareceu nas ofertas do DCC de 2021/2 a 2026/1.");
  });

  it("does not say that a subject of another department is not offered", () => {
    open("MAT001", 0);
    expect(fact("Última oferta encontrada")).toBe("Sem informação. As ofertas que temos são só do DCC.");
    expect(dialog().textContent).not.toContain("Não apareceu");
  });

  it("shows text with < as text", () => {
    open("MAT001", 0);
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Cálculo <b>I</b>");
    expect(dialog().querySelector("b")).toBeNull();
  });

  it("marks the prerequisites already done and warns about what is missing", () => {
    open("DCC003", 2);
    const prereqs = fact("Pré-requisitos")!;
    expect(prereqs).toContain("DCC002 Estruturas de Dados");
    expect(prereqs).toContain("DCC001 Programação");
    expect(prereqs).toContain("✓ cursada");
    expect(dialog().textContent).toContain("Falta cursar Estruturas de Dados antes.");
  });

  it("counts what is planned before as done, and has no lock in a past column", () => {
    open("DCC003", 3, fakePlan({ semesters: [["DCC002"], ["DCC003"]] }));
    expect(dialog().textContent).not.toContain("Falta cursar");
  });

  it("has no lock in a past column", () => {
    open("DCC003", 1);
    expect(dialog().textContent).not.toContain("Falta cursar");
  });

  it("unchecking in a past period keeps the subject there and locks what depends on it", () => {
    const { log } = open("DCC001", 0);
    expect(done().checked).toBe(true);
    done().focus();
    fireEvent.click(done());
    expect(done().checked).toBe(false);
    expect(document.activeElement).toBe(done());
    expect(log.plan.past![0]).toEqual(["DCC001", "MAT001"]);
    expect(log.plan.completed).toEqual(["MAT001"]);
    expect(log.messages).toEqual(["Programação não está mais marcada como cursada."]);
    expect(log.closed).toBe(0);
  });

  it("locks the dependent subject after its prerequisite is unchecked", () => {
    open("DCC006", 2, fakePlan({ completed: ["MAT001"], semesters: [["DCC006"]] }));
    expect(dialog().textContent).toContain("Falta cursar Programação antes.");
  });

  it("checks a subject of the current period", () => {
    const { log } = open("DCC005", 2, fakePlan({ semesters: [["DCC005"]] }));
    fireEvent.click(done());
    expect(done().checked).toBe(true);
    expect(log.messages).toEqual(["Redes marcada como cursada."]);
  });

  it("does not offer the check for a topic taken before and repeated now", () => {
    const plan = fakePlan({ completed: ["DCC030"], past: [["DCC030"], []], semesters: [["DCC030"]] });
    open("DCC030", 2, plan);
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(dialog().textContent).toContain("Você já cursou esta matéria em outro período.");
  });

  it("moves a repeated topic without leaving the other one behind", () => {
    const plan = fakePlan({ completed: ["DCC030"], past: [["DCC030"], []], semesters: [["DCC030"], []] });
    const { log } = open("DCC030", 2, plan);
    fireEvent.change(period(), { target: { value: "3" } });
    expect(log.plan.past![0]).toEqual(["DCC030"]);
    expect(log.plan.semesters).toEqual([[], ["DCC030"]]);
    expect(log.messages).toEqual(["Tópicos foi para o 4º período."]);
    expect(log.closed).toBe(1);
  });

  it("lists every column in the period field and marks the current one", () => {
    open("DCC005", 2, fakePlan({ semesters: [["DCC005"], []] }));
    expect([...period().options].map((option) => option.text)).toEqual([
      "1º período",
      "2º período",
      "3º período (agora)",
      "4º período",
    ]);
    expect(period().value).toBe("2");
  });

  it("does not mark a failed subject as done when its period changes", () => {
    const { log } = open("DCC001", 0);
    fireEvent.click(done());
    fireEvent.change(period(), { target: { value: "1" } });
    expect(log.plan.past).toEqual([["MAT001"], ["DCC001"]]);
    expect(log.plan.completed).toEqual(["MAT001"]);
  });

  it("opens the list with the arrows, instead of moving at once", () => {
    const { log } = open("DCC005", 2, fakePlan({ semesters: [["DCC005"], []] }));
    const showPicker = vi.fn();
    period().showPicker = showPicker;
    expect(fireEvent.keyDown(period(), { key: "ArrowDown" })).toBe(false);
    expect(showPicker).toHaveBeenCalledOnce();
    expect(log.messages).toEqual([]);
  });

  it("takes the subject out of the plan", () => {
    const { log } = open("DCC005", 2, fakePlan({ semesters: [["DCC005"]] }));
    fireEvent.click(screen.getByRole("button", { name: "Tirar do plano" }));
    expect(log.plan.semesters).toEqual([[]]);
    expect(log.messages).toEqual(["Redes saiu do plano."]);
    expect(log.closed).toBe(1);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("says that a code is not in the catalog, without talking about offers of the DCC", () => {
    open("XYZ999", 2, fakePlan({ semesters: [["XYZ999"], []] }));
    expect(screen.getAllByText("Esta matéria não está no catálogo atual.").length).toBeGreaterThan(0);
    expect(screen.queryByText(/ofertas/)).toBeNull();
  });

  it("opens for a code of the saved plan that the catalog does not have", () => {
    open("__proto__", 2, fakePlan({ semesters: [["__proto__"]] }));
    expect(dialog().textContent).toContain("Esta matéria não está no catálogo atual.");
  });

  it.each([
    ["the X", () => fireEvent.click(screen.getByRole("button", { name: "Fechar" }))],
    ["Escape", () => fireEvent(dialog(), new Event("cancel", { cancelable: true }))],
    [
      "a touch outside",
      () => {
        fireEvent.pointerDown(dialog());
        fireEvent.click(dialog());
      },
    ],
  ])("closes with %s and gives the focus back", (_, close) => {
    const { log, opener } = open("DCC001", 0);
    expect(dialog().contains(document.activeElement)).toBe(true);
    close();
    expect(log.closed).toBe(1);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("stays open when a press that began inside ends outside", () => {
    const { log } = open("DCC001", 0);
    fireEvent.pointerDown(screen.getByRole("heading", { level: 2 }));
    fireEvent.click(dialog());
    fireEvent.click(within(dialog()).getByText("Variáveis e funções."));
    expect(log.closed).toBe(0);
  });

  it("marks the user's chosen areas with a word in Notas e cursos and restores focus on Voltar", () => {
    const fitData = {
      subjects: { DCC005: { scores: { systems: 10, software: 4 }, reviewed: false } },
      topics: {},
    };
    const host = board(fakePlan({ profiles: ["systems"], semesters: [["DCC005"]] }), (props) => (
      <SubjectSheet {...props} catalog={fake} pathway={fakePathway} code="DCC005" column={2} fitData={fitData} />
    ));
    render(host.element);
    fireEvent.click(screen.getByRole("button", { name: "Abrir" }));

    const notesBtn = screen.getByRole("button", { name: "Notas e cursos" });
    fireEvent.click(notesBtn);
    expect(dialog().textContent).toContain("Sua área");
    expect(dialog().textContent).toContain("10/10");
    expect(dialog().textContent).toContain("ainda não foram conferidas");

    const backBtn = screen.getByRole("button", { name: "Voltar" });
    expect(document.activeElement).toBe(backBtn);
    fireEvent.click(backBtn);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Notas e cursos" }));
  });
});
