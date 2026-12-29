import { changeIntendedCourse, regularPast, startPlan } from "../../../shared/plan.ts";
import type { Catalog, Setup } from "../../../shared/types.ts";
import { currentPathway } from "../home/facade.ts";
import { CORE, type Intended } from "../plan/core.ts";

/** From left to right: going back moves to the other side. */
export const steps = ["course", "intended", "period", "areas", "review", "plan"] as const;
type Step = (typeof steps)[number];

/** The curriculum of the plan. In the core, `course` is the intended one. */
export type Chosen = Pick<Setup, "course" | "version" | "pathway" | "entry">;

/** Nothing here is saved: the plan only exists after the review. */
export type Answers = {
  step: Exclude<Step, "plan">;
  chosen: Chosen | null;
  /** "Ainda não sei" is also an answer, and it leaves `chosen` as it was. */
  intendedAnswered: boolean;
  period: number | null;
  profiles: string[];
  /** The review. It lasts while the answers that filled it are the same. */
  past: string[][] | null;
};

export const noAnswers: Answers = {
  step: "course",
  chosen: null,
  intendedAnswered: false,
  period: null,
  profiles: [],
  past: null,
};

/** What the person chose in the first question. */
export const courseOf = (chosen: Chosen | null) => (chosen?.entry ? CORE : chosen?.course);

export function answerCourse(catalog: Catalog, answers: Answers, id: string): Answers {
  if (id === courseOf(answers.chosen)) return answers;
  const { course, version, pathway } = currentPathway(catalog, id);
  const chosen: Chosen = {
    course: course.id,
    version: version.id,
    pathway: pathway.id,
    ...(course.id === CORE ? { entry: CORE } : {}),
  };
  return { ...answers, chosen, intendedAnswered: false, past: null };
}

/** The same curriculum and pathway that a plan of the core gets when it changes. */
export function answerIntended(catalog: Catalog, answers: Answers, id: Intended): Answers {
  if (answers.intendedAnswered && id === answers.chosen!.course) return answers;
  const core = answerCourse(catalog, noAnswers, CORE).chosen!;
  const plan = startPlan(catalog, { ...core, profiles: [], currentPeriod: 1 }, []);
  const { course, version, pathway } = changeIntendedCourse(catalog, plan, id);
  return { ...answers, chosen: { course, version, pathway, entry: CORE }, intendedAnswered: true, past: null };
}

export function answerPeriod(answers: Answers, period: number): Answers {
  return period === answers.period ? answers : { ...answers, period, past: null };
}

export function answerCurriculum(catalog: Catalog, answers: Answers, chosen: Chosen): Answers {
  const next = { ...answers, chosen };
  return { ...next, past: answers.past && regularPast(catalog, setupOf(next)) };
}

/** Only after the questions, when there is an answer to each one. */
export function setupOf({ chosen, period, profiles }: Answers): Setup {
  return { ...chosen!, profiles, currentPeriod: period! };
}
