import finishedDark from "../../../brand/mascote/no-concluido-dark.svg";
import finishedLight from "../../../brand/mascote/no-concluido-light.svg";
import type { Catalog, Pathway, Plan } from "../../../shared/types.ts";
import type { Theme } from "../theme.ts";
import { distribution } from "./distribution.ts";
import { Notice } from "./Notice.tsx";

type Props = { catalog: Catalog; pathway: Pathway; plan: Plan; theme: Theme };

/** The only scene of the mascot on the board. It waits until every required subject is done, not only planned. */
export function PlanStatus({ catalog, pathway, plan, theme }: Props) {
  const done = new Set(plan.completed);
  if (Object.entries(pathway.subjects).some(([code, { period }]) => period !== null && !done.has(code))) return null;
  const state = distribution(catalog, plan);
  if (state === "incomplete") return null;
  if (state === "unclear") {
    return (
      <Notice>
        Você cursou todas as obrigatórias, mas não consigo confirmar a carga de optativas com os dados que tenho.
        Confira com o colegiado.
      </Notice>
    );
  }
  // The common core is not the whole course.
  if (plan.course === "computacao") return null;

  const free = pathway.groups.filter(({ kind }) => kind === "free");
  return (
    <div className="plan-status" data-scene="finished">
      <img src={theme === "dark" ? finishedDark : finishedLight} alt="" width="820" height="820" />
      <div>
        <p className="plan-status-title">Obrigatórias e optativas distribuídas.</p>
        {free.length > 0 && (
          <p>
            Fora desta conta: {free.map(({ name, minHours }) => `${name} (${minHours} h)`).join(", ")}. Confira com o
            colegiado.
          </p>
        )}
      </div>
    </div>
  );
}
