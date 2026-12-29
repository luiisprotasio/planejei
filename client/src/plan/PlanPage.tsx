import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import sceneDark from "../../../brand/mascote/no-comeco-dark.svg";
import sceneLight from "../../../brand/mascote/no-comeco-light.svg";
import { addSubject, changeIntendedCourse, semesterLimit } from "../../../shared/plan.ts";
import type { Catalog, Plan, Profile } from "../../../shared/types.ts";
import type { Draft } from "../data.ts";
import { nameOf, readableName } from "../home/facade.ts";
import type { Theme } from "../theme.ts";
import { Completed } from "./Completed.tsx";
import { CORE, startedInCore, type Intended } from "./core.ts";
import { IntendedCourse, IntendedCourseInvite, intendedName } from "./IntendedCourse.tsx";
import { planIssues, type PlanIssue } from "./issues.ts";
import { count, periodName } from "./labels.ts";
import { Notice } from "./Notice.tsx";
import { PlanStatus } from "./PlanStatus.tsx";
import { Restart } from "./Restart.tsx";
import { Semesters } from "./Semesters.tsx";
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
        <CurrentPlan catalog={catalog} profiles={profiles} theme={theme} plan={plan} onPlanChange={onPlanChange} />
      ) : (
        <div className="setup">
          <img src={theme === "dark" ? sceneDark : sceneLight} alt="" width="820" height="820" />
          <Setup catalog={catalog} profiles={profiles} draft={draft} onCreate={onPlanChange} />
        </div>
      )}
      <Restart hasPlan={hasPlan} onConfirm={() => onPlanChange(null)} />
    </section>
  );
}

type CurrentPlanProps = {
  catalog: Catalog;
  profiles: Profile[];
  theme: Theme;
  plan: Plan;
  onPlanChange(plan: Plan): void;
};

function CurrentPlan({ catalog, profiles, theme, plan, onPlanChange }: CurrentPlanProps) {
  const [announcement, setAnnouncement] = useState({ id: 0, text: "" });
  const intended = useRef<HTMLSelectElement>(null);
  const { course, version, pathway } = find(catalog, plan);
  if (!course || !version || !pathway) {
    return (
      <Notice>O currículo deste plano não está mais no catálogo. Não apaguei nada: o plano continua guardado.</Notice>
    );
  }

  const areas = profiles.filter(({ id }) => plan.profiles.includes(id)).map(({ name }) => name);
  const limit = semesterLimit(catalog, plan);
  const done = plan.completed.length;
  const inCore = startedInCore(plan);
  const overLimit = isOverLimit(catalog, plan);
  // Who started in the core stays there: the intended course is in its own field.
  const title = inCore ? (catalog.courses.find(({ id }) => id === CORE)?.name ?? course.name) : course.name;

  function change(next: Plan, text: string) {
    const warnings = newWarnings(catalog, plan, next);
    const suffix = warnings === 0 ? "" : ` ${count(warnings, "aviso novo", "avisos novos")} no plano.`;
    // The caller moves the focus right after this, so the new screen must be ready.
    flushSync(() => {
      onPlanChange(next);
      setAnnouncement(({ id }) => ({ id: id + 1, text: text + suffix }));
    });
  }

  function changeCourse(id: Intended) {
    const next = changeIntendedCourse(catalog, { ...plan, entry: CORE }, id);
    const name = id === CORE ? "nenhum ainda" : intendedName(catalog, id);
    const limitText = isOverLimit(catalog, next) ? " O plano passa do máximo de semestres do curso." : "";
    change(next, `Curso pretendido: ${name}.${limitText}`);
  }

  return (
    <>
      <h2>{title}</h2>
      {inCore && (
        <div className="plan-intended">
          <IntendedCourse
            ref={intended}
            id="plan-intended"
            hint="Você pode trocar quando quiser. Nada sai do plano."
            catalog={catalog}
            value={plan.course}
            onChange={changeCourse}
          />
        </div>
      )}
      {overLimit && (
        <Notice>
          O plano vai até o {periodName(plan, plan.semesters.length - 1)}, e o máximo de {course.name} é{" "}
          {version.maxSemesters}. Não apaguei nada, mas não dá para acrescentar outro semestre.
        </Notice>
      )}
      <dl className="plan-summary">
        <div>
          <dt>Você está no</dt>
          <dd>{periodName(plan, 0)}</dd>
        </div>
        <div>
          <dt>Já cursadas</dt>
          <dd>{done === 0 ? "Nenhuma matéria cursada" : count(done, "matéria cursada", "matérias cursadas")}</dd>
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
      <p className="visually-hidden" aria-live="polite" data-announcer>
        {/* A new key makes the same text be read again. */}
        <span key={announcement.id}>{announcement.text}</span>
      </p>
      <Completed catalog={catalog} pathway={pathway} plan={plan} onChange={change} />
      <PlanStatus catalog={catalog} pathway={pathway} plan={plan} theme={theme} />
      <Semesters catalog={catalog} pathway={pathway} plan={plan} overLimit={overLimit} onChange={change} />
      {/* The suggestions go here, right after the semesters that receive them. The core has none. */}
      {plan.course === CORE ? (
        <IntendedCourseInvite onChoose={() => intended.current?.focus()} />
      ) : (
        <Suggestions
          catalog={catalog}
          profiles={profiles}
          plan={plan}
          onAdd={(code, semester) =>
            change(
              addSubject(catalog, plan, code, semester),
              `Adicionada ao ${periodName(plan, semester)}: ${nameOf(catalog, code)}.`,
            )
          }
        />
      )}
    </>
  );
}

function find(catalog: Catalog, plan: Plan) {
  const course = catalog.courses.find(({ id }) => id === plan.course);
  const version = course?.versions.find(({ id }) => id === plan.version);
  const pathway = version?.pathways.find(({ id }) => id === plan.pathway);
  return { course, version, pathway };
}

/** semesterLimit is never below 1, so it does not tell when the current period is already over the limit. */
function isOverLimit(catalog: Catalog, plan: Plan) {
  const max = find(catalog, plan).version?.maxSemesters ?? null;
  return max !== null && plan.currentPeriod + plan.semesters.length - 1 > max;
}

/** How many warnings the change brought, on the changed subject or on the others. */
function newWarnings(catalog: Catalog, before: Plan, after: Plan) {
  const issues = (plan: Plan) => planIssues(catalog, find(catalog, plan).pathway, plan);
  // Without the semester: a subject that moves takes its old warning along.
  const key = ({ code, kind, missing }: PlanIssue) => JSON.stringify([code, kind, missing]);
  const known = new Set(issues(before).map(key));
  return issues(after).filter((issue) => !known.has(key(issue))).length;
}
