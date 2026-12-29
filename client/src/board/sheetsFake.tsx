import { StrictMode, useState } from "react";
import type { Catalog, Plan, Subject } from "../../../shared/types.ts";

/** A small catalog with every kind of missing data. */
export const fake: Catalog = {
  sources: { ppc: "https://example.edu/ppc.pdf" },
  offerTerms: ["2021/2", "2026/1"],
  courses: [
    {
      id: "bcc",
      name: "Ciência da Computação",
      versions: [
        {
          id: "v",
          current: true,
          totalHours: 3000,
          minSemesters: null,
          maxSemesters: null,
          sources: [],
          pathways: [
            {
              id: "p",
              name: "Percurso",
              groups: [{ id: "g", name: "Grupo", minHours: 0, maxHours: 900, kind: "list" }],
              subjects: {
                DCC001: { group: "g", period: 1, prerequisites: [] },
                MAT001: { group: "g", period: 1, prerequisites: [] },
                DCC002: { group: "g", period: 2, prerequisites: ["DCC001"] },
                DCC005: { group: "g", period: 3, prerequisites: [] },
                DCC006: { group: "g", period: 3, prerequisites: ["DCC001"] },
                DCC003: { group: "g", period: 4, prerequisites: ["DCC002", "DCC001"] },
                DCC004: { group: "g", period: null, prerequisites: null },
                DCC030: { group: "g", period: null, prerequisites: [] },
              },
            },
          ],
        },
      ],
    },
  ],
  subjects: Object.fromEntries(
    (
      [
        ["DCC001", "Programação", { syllabus: "Variáveis e funções.", syllabusSource: "ppc", offers: ["2026/1"] }],
        ["MAT001", "Cálculo <b>I</b>", { hours: null }],
        ["DCC002", "Estruturas de Dados", {}],
        ["DCC005", "Redes", {}],
        ["DCC006", "Sistemas", {}],
        ["DCC003", "Algoritmos", {}],
        ["DCC004", "Sem Dados", { hours: null }],
        ["DCC030", "Tópicos", { isTopic: true, syllabusSource: "ppc" }],
      ] as [string, string, Partial<Subject>][]
    ).map(([code, name, extra]) => [
      code,
      { code, name, hours: 60, hoursSource: null, syllabus: null, isTopic: false, offers: [], ...extra },
    ]),
  ),
};

export const fakePathway = fake.courses[0]!.versions[0]!.pathways[0]!;

/** In the third period: columns 0 and 1 are past, 2 is the current one. */
export function fakePlan(change: Partial<Plan> = {}): Plan {
  return {
    schema: 1,
    course: "bcc",
    version: "v",
    pathway: "p",
    profiles: [],
    currentPeriod: 3,
    completed: ["DCC001", "MAT001"],
    past: [["DCC001", "MAT001"], []],
    semesters: [[], []],
    ...change,
  };
}

export type Log = { plan: Plan; messages: string[]; closed: number };

/** What the board does: keeps the plan and removes the window when it closes. */
export function board(start: Plan, sheet: (props: {
  plan: Plan;
  onChange(next: Plan, message: string): void;
  onClose(): void;
}) => React.ReactNode) {
  const log: Log = { plan: start, messages: [], closed: 0 };
  function Board() {
    const [plan, setPlan] = useState(start);
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Abrir
        </button>
        {open &&
          sheet({
            plan,
            onChange(next, message) {
              log.plan = next;
              log.messages.push(message);
              setPlan(next);
            },
            onClose() {
              log.closed += 1;
              setOpen(false);
            },
          })}
      </>
    );
  }
  return {
    log,
    element: (
      <StrictMode>
        <Board />
      </StrictMode>
    ),
  };
}
