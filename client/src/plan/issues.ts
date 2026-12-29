import { checkPlan } from "../../../shared/plan.ts";
import type { Catalog, Issue, Pathway, Plan } from "../../../shared/types.ts";
import { nameOf } from "../home/facade.ts";
import { CORE } from "./core.ts";

export type PlanIssue = Omit<Issue, "kind"> & { kind: Issue["kind"] | "outside_course" };

const names = new Intl.ListFormat("pt-BR");

/** checkPlan gives the same kind to a subject out of the pathway and to one with no published prerequisites. */
export function planIssues(catalog: Catalog, pathway: Pathway | undefined, plan: Plan): PlanIssue[] {
  return checkPlan(catalog, plan).map((issue) =>
    pathway && issue.kind === "unknown_prerequisite" && !Object.hasOwn(pathway.subjects, issue.code)
      ? { ...issue, kind: "outside_course" }
      : issue,
  );
}

export function issueText(catalog: Catalog, plan: Plan, { kind, missing }: PlanIssue) {
  if (kind === "unknown_subject") return "Matéria fora do catálogo atual.";
  if (kind === "outside_course") return outsideText(catalog, plan);
  if (kind === "unknown_prerequisite") return "Pré-requisito não publicado; confira com o colegiado.";
  return `Falta cursar ${names.format(missing.map((code) => nameOf(catalog, code)))} antes.`;
}

export function outsideText(catalog: Catalog, plan: Plan) {
  const name = catalog.courses.find(({ id }) => id === plan.course)?.name ?? plan.course;
  return plan.course === CORE ? `Fora do tronco comum de ${name}.` : `Fora do currículo ${plan.version} de ${name}.`;
}
