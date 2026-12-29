import { useEffect, useLayoutEffect, useRef, type Dispatch, type MouseEvent, type SetStateAction } from "react";
import type { Catalog, Plan, Profile } from "../../../shared/types.ts";
import { Board } from "../board/Board.tsx";
import { useScreen } from "../screen.ts";
import { steps, type Answers } from "../start/answers.ts";
import { Start } from "../start/Start.tsx";
import type { Theme } from "../theme.ts";
import { Notice } from "./Notice.tsx";
import { Restart } from "./Restart.tsx";

/** In milliseconds: the usual limit between the two taps. */
export const DOUBLE_TAP = 500;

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
    // Only the questions: on the board it would get in the way. The keyboard has no detail.
    if (shown === "plan" || event.detail === 0 || performance.now() - arrived.current > DOUBLE_TAP) return;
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
            <Board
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
