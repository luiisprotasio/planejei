import finishedDark from "../../../brand/mascote/no-concluido-dark.svg";
import finishedLight from "../../../brand/mascote/no-concluido-light.svg";
import lockedDark from "../../../brand/mascote/no-pre-requisito-dark.svg";
import lockedLight from "../../../brand/mascote/no-pre-requisito-light.svg";
import { checkPlan } from "../../../shared/plan.ts";
import type { Catalog, Pathway, Plan } from "../../../shared/types.ts";
import type { Theme } from "../theme.ts";
import { CORE } from "./core.ts";
import { distribution } from "./distribution.ts";
import { Notice } from "./Notice.tsx";

type Props = { catalog: Catalog; pathway: Pathway; plan: Plan; theme: Theme };

/** The only place of the plan with a scene of the mascot, so there is never more than one. */
export function PlanStatus({ catalog, pathway, plan, theme }: Props) {
  const locked = checkPlan(catalog, plan).filter(({ kind }) => kind === "missing_prerequisite").length;
  if (locked > 0) {
    return (
      <div className="plan-status" data-scene="locked">
        <img src={theme === "dark" ? lockedDark : lockedLight} alt="" width="820" height="820" />
        <div>
          <p className="plan-status-title">
            {locked === 1 ? "1 matéria ainda está trancada." : `${locked} matérias ainda estão trancadas.`}
          </p>
          <p>O aviso em cada uma diz o que falta. Mude a ordem ou marque o que você já cursou.</p>
        </div>
      </div>
    );
  }

  const state = distribution(catalog, plan);
  if (state === "incomplete") return null;
  if (state === "unclear") {
    return (
      <Notice>
        Todas as obrigatórias estão no plano, mas não consigo confirmar a carga de optativas com os dados que tenho.
        Confira com o colegiado.
      </Notice>
    );
  }

  if (plan.course === CORE) {
    return (
      <div className="plan-status" data-scene="core">
        <div>
          <p className="plan-status-title">O tronco comum está completo.</p>
          <p>O curso continua. Escolha um curso pretendido para simular os próximos semestres.</p>
        </div>
      </div>
    );
  }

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
