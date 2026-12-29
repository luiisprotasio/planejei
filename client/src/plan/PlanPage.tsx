import { useEffect, useRef } from "react";
import sceneDark from "../../../brand/mascote/no-comeco-dark.svg";
import sceneLight from "../../../brand/mascote/no-comeco-light.svg";
import { addSubject, semesterLimit } from "../../../shared/plan.ts";
import type { Catalog, Plan, Profile } from "../../../shared/types.ts";
import type { Draft } from "../data.ts";
import { readableName } from "../home/facade.ts";
import type { Theme } from "../theme.ts";
import { Notice, UnknownLimit } from "./Notice.tsx";
import { Restart } from "./Restart.tsx";
import { Setup } from "./Setup.tsx";
import { Suggestions } from "./Suggestions.tsx";

type Props = {
  catalog: Catalog;
  profiles: Profile[];
  theme: Theme;
  draft: Draft;
  plan: Plan | null;
  recovered: boolean;
  saving: boolean;
  onPlanChange(plan: Plan | null): void;
};

export function PlanPage({ catalog, profiles, theme, draft, plan, recovered, saving, onPlanChange }: Props) {
  const title = useRef<HTMLHeadingElement>(null);
  const hasPlan = plan !== null;
  const shownPlan = useRef(hasPlan);

  useEffect(() => {
    if (shownPlan.current === hasPlan) return;
    shownPlan.current = hasPlan;
    // The button that was pressed is gone, so the keyboard goes on from the top.
    title.current?.focus();
  }, [hasPlan]);

  return (
    <section className="container plan">
      <h1 ref={title} tabIndex={-1}>
        Meu plano
      </h1>
      <div role="status">
        {recovered && <Notice>Não consegui ler o plano salvo. Guardei uma cópia e comecei outro.</Notice>}
        {!saving && (
          <Notice>Este navegador não está salvando o plano. Ele some quando você fechar a página.</Notice>
        )}
      </div>
      {plan ? (
        <>
          <Summary catalog={catalog} profiles={profiles} plan={plan} onPlanChange={onPlanChange} />
          <Restart onConfirm={() => onPlanChange(null)} />
        </>
      ) : (
        <div className="setup">
          <img src={theme === "dark" ? sceneDark : sceneLight} alt="" width="820" height="820" />
          <Setup catalog={catalog} profiles={profiles} draft={draft} onCreate={onPlanChange} />
        </div>
      )}
    </section>
  );
}

type SummaryProps = { catalog: Catalog; profiles: Profile[]; plan: Plan; onPlanChange(plan: Plan): void };

function Summary({ catalog, profiles, plan, onPlanChange }: SummaryProps) {
  const course = catalog.courses.find(({ id }) => id === plan.course);
  const version = course?.versions.find(({ id }) => id === plan.version);
  const pathway = version?.pathways.find(({ id }) => id === plan.pathway);
  if (!course || !version || !pathway) {
    return (
      <Notice>O currículo deste plano não está mais no catálogo. Não apaguei nada: o plano continua guardado.</Notice>
    );
  }

  const areas = profiles.filter(({ id }) => plan.profiles.includes(id)).map(({ name }) => name);
  const limit = semesterLimit(catalog, plan);
  const done = plan.completed.length;

  return (
    <>
      <h2>{course.name}</h2>
      <dl className="plan-summary">
        <div>
          <dt>Você está no</dt>
          <dd>{plan.currentPeriod}º período</dd>
        </div>
        <div>
          <dt>Já cursadas</dt>
          <dd>
            {done === 0 ? "Nenhuma matéria cursada" : done === 1 ? "1 matéria cursada" : `${done} matérias cursadas`}
          </dd>
        </div>
        {limit !== null && (
          <div>
            <dt>Semestres que cabem no plano</dt>
            <dd>{`Até ${limit}, contando o atual`}</dd>
          </div>
        )}
        <div>
          <dt>Currículo {version.id}</dt>
          <dd>{readableName(pathway.name)}</dd>
        </div>
        {areas.length > 0 && (
          <div>
            <dt>Áreas</dt>
            <dd>{areas.join(", ")}</dd>
          </div>
        )}
      </dl>
      {limit === null && <UnknownLimit />}
      <Suggestions
        catalog={catalog}
        profiles={profiles}
        plan={plan}
        onAdd={(code, semester) => onPlanChange(addSubject(catalog, plan, code, semester))}
      />
    </>
  );
}
