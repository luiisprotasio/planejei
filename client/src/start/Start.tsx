import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { regularPast, startPlan } from "../../../shared/plan.ts";
import type { Catalog, Plan, Profile } from "../../../shared/types.ts";
import type { ExportImportDeps } from "../board/exportImportContracts.ts";
import { ExportImportSheet } from "../board/ExportImportSheet.tsx";
import { CORE } from "../plan/core.ts";
import { duration } from "../subjects/motion.ts";
import {
  answerCourse,
  answerCurriculum,
  answerIntended,
  answerPeriod,
  courseOf,
  setupOf,
  type Answers,
} from "./answers.ts";
import { AreasQuestion, CourseQuestion, IntendedQuestion, PeriodQuestion } from "./Questions.tsx";
import { Progress } from "./Progress.tsx";
import { Review } from "./Review.tsx";
import "./start.css";

type Props = {
  catalog: Catalog;
  profiles: Profile[];
  /** The one on the screen, which stays for a moment after `answers.step` changes. */
  step: Answers["step"];
  answers: Answers;
  onAnswersChange: Dispatch<SetStateAction<Answers>>;
  /** Temporary injection hook until #96 and #97 land on main. */
  exportImportDeps?: Partial<ExportImportDeps>;
  onCreate(plan: Plan): void;
};

const progress = { course: 1, intended: 1, period: 2, areas: 3, review: 3 } as const;
const questions = "course intended period areas";

/**
 * What comes before the plan. Each step goes straight into the page, so its parts enter one after the other.
 * The graph already walks to the next step while the question leaves.
 */
export function Start(props: Props) {
  return (
    <>
      {props.step !== "review" && <Progress step={progress[props.answers.step]} stays={questions} />}
      <Question {...props} />
    </>
  );
}

function Question({ catalog, profiles, step, answers, onAnswersChange, exportImportDeps, onCreate }: Props) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [importing, setImporting] = useState(false);
  useEffect(() => () => clearTimeout(timer.current), []);

  /** The choice shows before the screen leaves. */
  function soon(work: () => void) {
    clearTimeout(timer.current);
    const time = duration("--base");
    if (time > 0) timer.current = setTimeout(work, time);
    else work();
  }

  const show = (next: Answers["step"]) => onAnswersChange((latest) => ({ ...latest, step: next }));

  function answer(next: Answers, following: Answers["step"]) {
    onAnswersChange(next);
    soon(() => show(following));
  }

  function back(to: Answers["step"]) {
    clearTimeout(timer.current);
    show(to);
  }

  function finishQuestions() {
    const setup = setupOf(answers);
    // Nothing to review in the 1st period.
    if (setup.currentPeriod === 1) return onCreate(startPlan(catalog, setup, []));
    onAnswersChange({ ...answers, step: "review", past: answers.past ?? regularPast(catalog, setup) });
  }

  const inCore = courseOf(answers.chosen) === CORE;

  switch (step) {
    case "course":
      return (
        <>
          <CourseQuestion
            catalog={catalog}
            value={courseOf(answers.chosen)}
            onAnswer={(id) => answer(answerCourse(catalog, answers, id), id === CORE ? "intended" : "period")}
            onOpenImport={() => setImporting(true)}
          />
          {importing && (
            <ExportImportSheet
              catalog={catalog}
              deps={exportImportDeps}
              onImport={(plan) => {
                setImporting(false);
                onCreate(plan);
              }}
              onClose={() => setImporting(false)}
            />
          )}
        </>
      );
    case "intended":
      return (
        <IntendedQuestion
          catalog={catalog}
          value={answers.intendedAnswered ? answers.chosen!.course : undefined}
          onAnswer={(id) => answer(answerIntended(catalog, answers, id), "period")}
          onBack={() => back("course")}
        />
      );
    case "period":
      return (
        <PeriodQuestion
          value={answers.period}
          onAnswer={(period) => answer(answerPeriod(answers, period), "areas")}
          onBack={() => back(inCore ? "intended" : "course")}
        />
      );
    case "areas":
      return (
        <AreasQuestion
          catalog={catalog}
          profiles={profiles}
          answers={answers}
          onAreasChange={(ids) => onAnswersChange({ ...answers, profiles: ids })}
          onCurriculumChange={(chosen) => onAnswersChange(answerCurriculum(catalog, answers, chosen))}
          onAnswer={finishQuestions}
          onBack={() => back("period")}
        />
      );
    case "review":
      return (
        <Review
          catalog={catalog}
          answers={answers}
          onPastChange={(past) => onAnswersChange({ ...answers, past })}
          onCurriculumChange={(chosen) => onAnswersChange(answerCurriculum(catalog, answers, chosen))}
          onConfirm={() => onCreate(startPlan(catalog, setupOf(answers), answers.past!))}
          onBack={() => back("areas")}
        />
      );
  }
}
