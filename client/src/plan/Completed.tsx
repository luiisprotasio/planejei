import { useRef, useState } from "react";
import { toggleCompleted } from "../../../shared/plan.ts";
import type { Catalog, Pathway, Plan } from "../../../shared/types.ts";
import { nameOf } from "../home/facade.ts";
import { pathwayRows } from "../subjects/search.ts";
import { outsideText } from "./issues.ts";
import { periodName } from "./labels.ts";
import { Chevron } from "./Semesters.tsx";
import { SubjectPicker } from "./SubjectPicker.tsx";
import { Warning } from "./Warning.tsx";

type Props = {
  catalog: Catalog;
  pathway: Pathway;
  plan: Plan;
  /** Must update the screen before it returns: the focus moves right after. */
  onChange(next: Plan, message: string): void;
};

export function Completed(props: Props) {
  const [open, setOpen] = useState(false);

  return (
    <details className="completed" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <Chevron />
        <h2>Já cursei</h2>
      </summary>
      {open && <CompletedList {...props} />}
    </details>
  );
}

function CompletedList({ catalog, pathway, plan, onChange }: Props) {
  const others = useRef<HTMLFieldSetElement>(null);
  const done = new Set(plan.completed);
  const required = pathwayRows(catalog, pathway).filter(({ entry }) => entry.period !== null);
  const periods = [...new Set(required.map(({ entry }) => entry.period!))];
  const requiredCodes = new Set(required.map(({ code }) => code));
  const otherCodes = [...done].filter((code) => !requiredCodes.has(code));

  function toggle(code: string) {
    const text = done.has(code) ? "Desmarcada" : "Marcada como cursada";
    onChange(toggleCompleted(plan, code), `${text}: ${nameOf(catalog, code)}.`);
  }

  function togglePeriod(period: number, codes: string[]) {
    const missing = codes.filter((code) => !done.has(code));
    const changed = missing.length > 0 ? missing : codes;
    onChange(
      changed.reduce(toggleCompleted, plan),
      `${period}º período ${missing.length > 0 ? "marcado como cursado" : "desmarcado"}.`,
    );
  }

  return (
    <div className="completed-periods">
      {periods.map((period) => {
        const rows = required.filter(({ entry }) => entry.period === period);
        const amount = rows.filter(({ code }) => done.has(code)).length;
        return (
          <fieldset key={period}>
            <legend>{period}º período</legend>
            <label className="completed-all">
              <input
                type="checkbox"
                aria-label={`Todo o ${period}º período`}
                checked={amount === rows.length}
                ref={(input) => {
                  if (input) input.indeterminate = amount > 0 && amount < rows.length;
                }}
                onChange={() => togglePeriod(period, rows.map(({ code }) => code))}
              />
              Todo o período
            </label>
            {rows.map(({ code, name }) => {
              const semester = plan.semesters.findIndex((codes) => codes.includes(code));
              return (
                <label key={code}>
                  <input type="checkbox" checked={done.has(code)} onChange={() => toggle(code)} />
                  <span>
                    {name}{" "}
                    <span className="subject-meta">
                      {code}
                      {semester >= 0 && ` · está no ${periodName(plan, semester)}`}
                    </span>
                  </span>
                </label>
              );
            })}
          </fieldset>
        );
      })}

      <fieldset ref={others} className="completed-others">
        <legend>Optativas e outras</legend>
        {otherCodes.length > 0 && (
          <ul>
            {otherCodes.map((code) => (
              <li key={code}>
                <span>
                  <span className="subject-name">{nameOf(catalog, code)}</span>
                  {Object.hasOwn(catalog.subjects, code) ? (
                    <>
                      <span className="subject-meta"> {code}</span>
                      {!Object.hasOwn(pathway.subjects, code) && <Warning>{outsideText(catalog, plan)}</Warning>}
                    </>
                  ) : (
                    <Warning>Matéria fora do catálogo atual.</Warning>
                  )}
                </span>
                <button
                  type="button"
                  className="quiet"
                  aria-label={`Remover ${nameOf(catalog, code)}`}
                  onClick={() => {
                    toggle(code);
                    others.current?.querySelector("input")?.focus();
                  }}
                >
                  Remover
                </button>
              </li>
            ))}
          </ul>
        )}
        <SubjectPicker catalog={catalog} pathway={pathway} exclude={plan.completed} onPick={toggle} />
      </fieldset>
    </div>
  );
}
