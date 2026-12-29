import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type MouseEvent,
  type RefObject,
  type SetStateAction,
} from "react";
import { flushSync } from "react-dom";
import { addSubject, changeIntendedCourse, semesterLimit } from "../../../shared/plan.ts";
import type { Catalog, Plan, Profile } from "../../../shared/types.ts";
import { nameOf, readableName } from "../home/facade.ts";
import { useScreen } from "../screen.ts";
import { steps, type Answers } from "../start/answers.ts";
import { Start } from "../start/Start.tsx";
import type { Theme } from "../theme.ts";
import { Completed } from "./Completed.tsx";
import { CORE, startedInCore, type Intended } from "./core.ts";
import { IntendedCourse, IntendedCourseInvite, intendedName } from "./IntendedCourse.tsx";
import { planIssues, type PlanIssue } from "./issues.ts";
import { count, periodName } from "./labels.ts";
import { Notice } from "./Notice.tsx";
import { watchPlan } from "./planMotion.ts";
import { PlanStatus } from "./PlanStatus.tsx";
import { Restart } from "./Restart.tsx";
import { Semesters } from "./Semesters.tsx";
import { Suggestions } from "./Suggestions.tsx";

/** In milliseconds: the usual limit between the two taps. */
const DOUBLE_TAP = 500;

type Props = {
  catalog: Catalog;
  profiles: Profile[];
  theme: Theme;
  answers: Answers;
  onAnswersChange: Dispatch<SetStateAction<Answers>>;
  plan: Plan | null;
  recovered: boolean;
  /** Whether the unreadable plan has a copy. */
  backedUp?: boolean;
  saving: boolean;
  onPlanChange(plan: Plan | null): void;
};

export function PlanPage(props: Props) {
  const { catalog, profiles, theme, answers, onAnswersChange, plan, recovered, backedUp, saving, onPlanChange } = props;
  const page = useRef<HTMLElement>(null);
  const shown = useScreen(page, plan ? "plan" : answers.step, steps, () => {
    page.current?.querySelector("h1")?.focus({ preventScroll: true });
    document.documentElement.scrollTop = 0;
  });
  // The second tap of a double one must not answer the next question.
  const arrived = useRef(0);
  useLayoutEffect(() => {
    arrived.current = performance.now();
  }, [shown]);
  function ignoreDoubleTap(event: MouseEvent) {
    // The keyboard has no detail.
    if (event.detail === 0 || performance.now() - arrived.current > DOUBLE_TAP) return;
    event.preventDefault();
    event.stopPropagation();
  }
  // An erased plan is still on the screen while it leaves.
  const last = useRef(plan);
  useEffect(() => {
    if (plan) last.current = plan;
  }, [plan]);
  const shownPlan = plan ?? last.current;

  return (
    <section ref={page} className="container plan" data-step={shown} onClickCapture={ignoreDoubleTap}>
      <div role="status">
        {recovered && (
          <Notice>
            {backedUp
              ? "Não consegui ler o plano salvo. Guardei uma cópia e comecei outro."
              : "Não consegui ler o plano salvo nem guardar uma cópia. Não apaguei o antigo, mas criar outro plano ocupa o lugar dele."}
          </Notice>
        )}
        {!saving && (
          <Notice>Este navegador não está salvando o plano. Ele some quando você fechar a página.</Notice>
        )}
      </div>
      {shown !== "plan" ? (
        <Start
          catalog={catalog}
          profiles={profiles}
          step={shown}
          answers={answers}
          onAnswersChange={onAnswersChange}
          onCreate={onPlanChange}
        />
      ) : (
        shownPlan && (
          <>
            <h1 tabIndex={-1}>Meu plano</h1>
            <CurrentPlan
              page={page}
              catalog={catalog}
              profiles={profiles}
              theme={theme}
              plan={shownPlan}
              onPlanChange={onPlanChange}
            />
          </>
        )
      )}
      <Restart hasPlan={plan !== null} onConfirm={() => onPlanChange(null)} />
    </section>
  );
}

type CurrentPlanProps = {
  page: RefObject<HTMLElement | null>;
  catalog: Catalog;
  profiles: Profile[];
  theme: Theme;
  plan: Plan;
  onPlanChange(plan: Plan): void;
};

function CurrentPlan({ page, catalog, profiles, theme, plan, onPlanChange }: CurrentPlanProps) {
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
    const before = issuesOf(catalog, plan);
    const after = issuesOf(catalog, next);
    const warnings = newWarnings(before, after);
    const moved = JSON.stringify([plan.semesters, before]) !== JSON.stringify([next.semesters, after]);
    // Another course may change warnings everywhere. They only fade, and nothing slides.
    const settle = page.current && watchPlan(page.current, moved && next.course === plan.course);
    const suffix = warnings === 0 ? "" : ` ${count(warnings, "aviso novo", "avisos novos")} no plano.`;
    // The caller moves the focus right after this, so the new screen must be ready.
    flushSync(() => {
      onPlanChange(next);
      setAnnouncement(({ id }) => ({ id: id + 1, text: text + suffix }));
    });
    settle?.();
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
          <dd data-number>{done === 0 ? "Nenhuma matéria cursada" : count(done, "matéria cursada", "matérias cursadas")}</dd>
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

const issuesOf = (catalog: Catalog, plan: Plan) => planIssues(catalog, find(catalog, plan).pathway, plan);

/** How many warnings the change brought, on the changed subject or on the others. */
function newWarnings(before: PlanIssue[], after: PlanIssue[]) {
  // Without the semester: a subject that moves takes its old warning along.
  const key = ({ code, kind, missing }: PlanIssue) => JSON.stringify([code, kind, missing]);
  const known = new Set(before.map(key));
  return after.filter((issue) => !known.has(key(issue))).length;
}
