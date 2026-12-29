import { useId, type JSX, type ReactNode } from "react";
import { isDone, setCompleted, takeSubject } from "../../../shared/plan.ts";
import type { Catalog, Fit, Pathway, Plan, Profile } from "../../../shared/types.ts";
import { nameOf } from "../home/facade.ts";
import { Warning } from "../plan/Warning.tsx";
import { SubjectCard } from "../subjects/SubjectCard.tsx";
import { columnCount, doneBefore, isPast, missingFor, moveSubject, periodLabel } from "./columns.ts";

type Props = {
  catalog: Catalog;
  pathway: Pathway;
  plan: Plan;
  code: string;
  column: number;
  profilesList?: Profile[];
  fitData?: Fit;
  onChange(next: Plan, message: string): void;
  onClose(): void;
  notice?: ReactNode;
};

const names = new Intl.ListFormat("pt-BR");

export function SubjectSheet({
  catalog,
  pathway,
  plan,
  code,
  column,
  profilesList,
  fitData,
  onChange,
  onClose,
  notice,
}: Props): JSX.Element {
  const periodId = useId();
  const entry = Object.hasOwn(pathway.subjects, code) ? pathway.subjects[code] : undefined;
  const name = nameOf(catalog, code);
  const list = (codes: string[]) => names.format(codes.map((each) => nameOf(catalog, each)));

  const checked = isDone(plan, code, column);
  // A topic done before and planned again is another time: there is nothing to check here.
  const doneElsewhere =
    !checked &&
    !isPast(plan, column) &&
    (plan.past ?? []).flat().includes(code) &&
    plan.completed.includes(code);
  const missing = checked ? [] : missingFor(entry, doneBefore(plan, column));
  const current = plan.past?.length ?? 0;

  const topControls = (
    <>
      {doneElsewhere ? (
        <p>Você já cursou esta matéria em outro período. Aqui ela conta como outra vez.</p>
      ) : (
        <label className="sheet-tick">
          <input
            type="checkbox"
            checked={checked}
            onChange={(event) => {
              const done = event.target.checked;
              onChange(
                setCompleted(catalog, plan, code, done),
                done ? `${name} marcada como cursada.` : `${name} não está mais marcada como cursada.`,
              );
            }}
          />
          Já cursei
        </label>
      )}
      {missing.length > 0 && <Warning>Falta cursar {list(missing)} antes.</Warning>}
    </>
  );

  const bottomControls = (
    <>
      <div className="field">
        <label htmlFor={periodId}>Período</label>
        <select
          id={periodId}
          value={column}
          // On a closed list the arrows choose at once, and here choosing moves the subject.
          onKeyDown={(event) => {
            const select = event.currentTarget;
            if (!event.key.startsWith("Arrow") || event.altKey || !select.showPicker) return;
            event.preventDefault();
            select.showPicker();
          }}
          onChange={(event) => {
            const target = Number(event.target.value);
            onChange(
              moveSubject(catalog, plan, code, column, target),
              `${name} foi para o ${periodLabel(target)}.`,
            );
            onClose();
          }}
        >
          {Array.from({ length: columnCount(plan) }, (_, index) => (
            <option key={index} value={index}>
              {periodLabel(index)}
              {index === current ? " (agora)" : ""}
            </option>
          ))}
        </select>
      </div>
      <div className="sheet-actions">
        <button
          type="button"
          className="secondary"
          onClick={() => {
            onChange(takeSubject(catalog, plan, code, column), `${name} saiu do plano.`);
            onClose();
          }}
        >
          Tirar do plano
        </button>
      </div>
    </>
  );

  return (
    <SubjectCard
      catalog={catalog}
      pathway={pathway}
      code={code}
      completed={plan.completed}
      userProfiles={plan.profiles}
      profilesList={profilesList}
      fitData={fitData}
      topControls={topControls}
      bottomControls={bottomControls}
      notice={notice}
      onClose={onClose}
    />
  );
}
