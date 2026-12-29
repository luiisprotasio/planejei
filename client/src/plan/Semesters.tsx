import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  addSemester,
  addSubject,
  checkPlan,
  removeLastSemester,
  removeSubject,
  semesterHours,
  semesterLimit,
} from "../../../shared/plan.ts";
import type { Catalog, Issue, Pathway, Plan } from "../../../shared/types.ts";
import { nameOf } from "../home/facade.ts";
import { count, hoursText, periodName } from "./labels.ts";
import { UnknownLimit } from "./Notice.tsx";
import { SubjectPicker } from "./SubjectPicker.tsx";
import { Warning } from "./Warning.tsx";
import "./semesters.css";

type Props = {
  catalog: Catalog;
  pathway: Pathway;
  plan: Plan;
  /** Must update the screen before it returns: the focus moves right after. */
  onChange(next: Plan, message: string): void;
};

const names = new Intl.ListFormat("pt-BR");

function issueText(catalog: Catalog, { kind, missing }: Issue) {
  if (kind === "unknown_subject") return "Matéria fora do catálogo atual.";
  if (kind === "unknown_prerequisite") return "Pré-requisito não publicado; confira com o colegiado.";
  return `Falta cursar ${names.format(missing.map((code) => nameOf(catalog, code)))} antes.`;
}

export function Semesters({ catalog, pathway, plan, onChange }: Props) {
  const list = useRef<HTMLDivElement>(null);
  const actions = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [closed, setClosed] = useState<ReadonlySet<number>>(new Set());
  const [searching, setSearching] = useState<number | null>(null);
  // What the dialog asks about. It does not follow the plan, which changes while the dialog fades out.
  const [asked, setAsked] = useState({ name: "", count: 0 });

  const issues = checkPlan(catalog, plan);
  const limit = semesterLimit(catalog, plan);
  const full = limit !== null && plan.semesters.length >= limit;
  const last = plan.semesters.length - 1;
  const lastName = periodName(plan, last);
  const lastCount = plan.semesters[last]!.length;
  const allClosed = plan.semesters.every((_, index) => closed.has(index));
  // Topics have a new subject each time, so they can repeat.
  const exclude = [...plan.completed, ...plan.semesters.flat()].filter(
    (code) => !(Object.hasOwn(catalog.subjects, code) && catalog.subjects[code]!.isTopic),
  );

  const panel = (index: number) => list.current?.children[index];
  const focusTitle = (index: number) => panel(index)?.querySelector("summary")?.focus();

  function setOpen(index: number, open: boolean) {
    setClosed((current) => {
      if (current.has(index) !== open) return current;
      const next = new Set(current);
      if (open) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  function add() {
    onChange(addSemester(catalog, plan), `Adicionado: ${periodName(plan, last + 1)}.`);
    // At the limit the button leaves the screen.
    if (!actions.current?.querySelector(".primary")) focusTitle(last + 1);
  }

  function askToRemove() {
    // The dialog is read as soon as it opens, so the text goes first.
    flushSync(() => setAsked({ name: lastName, count: lastCount }));
    dialog.current?.showModal();
  }

  function removeLast() {
    dialog.current?.close();
    if (searching === last) setSearching(null);
    setOpen(last, true);
    onChange(removeLastSemester(plan), `Removido: ${lastName}.`);
    actions.current?.querySelector("button")?.focus();
  }

  function move(code: string, from: number, to: number) {
    setOpen(to, true);
    // Taking it out first moves only one when a topic repeats.
    onChange(
      addSubject(catalog, removeSubject(plan, code, from), code, to),
      `Movida para o ${periodName(plan, to)}: ${nameOf(catalog, code)}.`,
    );
    // It goes to the end of the other semester.
    [...(panel(to)?.querySelectorAll<HTMLElement>(".semester-subjects select") ?? [])].at(-1)?.focus();
  }

  function remove(code: string, from: number) {
    onChange(removeSubject(plan, code, from), `Removida do ${periodName(plan, from)}: ${nameOf(catalog, code)}.`);
    focusTitle(from);
  }

  return (
    <section className="semesters" aria-labelledby="semesters-title">
      <div className="semesters-top">
        <h2 id="semesters-title">Semestres</h2>
        {last > 0 && (
          <button
            type="button"
            className="quiet"
            onClick={() => setClosed(new Set(allClosed ? [] : plan.semesters.keys()))}
          >
            {allClosed ? "Abrir todos" : "Recolher todos"}
          </button>
        )}
      </div>

      <div ref={list} className="semesters-list">
        {plan.semesters.map((codes, index) => {
          const name = periodName(plan, index);
          const own = issues.filter(({ semester }) => semester === index);
          return (
            <details
              key={index}
              className="semester"
              open={!closed.has(index)}
              onToggle={(event) => setOpen(index, event.currentTarget.open)}
            >
              <summary>
                <Chevron />
                <span className="semester-heading">
                  <h3>{name}</h3>
                  <span className="subject-meta">{hoursText(semesterHours(catalog, codes))}</span>
                </span>
                {own.length > 0 && <Warning>{count(own.length, "aviso", "avisos")}</Warning>}
              </summary>

              {codes.length === 0 ? (
                <p className="semester-empty">Nenhuma matéria neste semestre.</p>
              ) : (
                <ul className="semester-subjects">
                  {codes.map((code, position) => (
                    <SemesterSubject
                      key={`${code}/${codes.slice(0, position).filter((other) => other === code).length}`}
                      catalog={catalog}
                      plan={plan}
                      code={code}
                      semester={index}
                      issue={own.find((issue) => issue.code === code)}
                      onMove={(to) => move(code, index, to)}
                      onRemove={() => remove(code, index)}
                    />
                  ))}
                </ul>
              )}

              <button
                type="button"
                className="quiet"
                aria-expanded={searching === index}
                aria-label={searching === index ? undefined : `Adicionar matéria ao ${name}`}
                onClick={(event) => {
                  const semester = event.currentTarget.parentElement!;
                  flushSync(() => setSearching(searching === index ? null : index));
                  semester.querySelector("input")?.focus();
                }}
              >
                {searching === index ? "Fechar busca" : "Adicionar matéria"}
              </button>
              {searching === index && (
                <SubjectPicker
                  catalog={catalog}
                  pathway={pathway}
                  exclude={exclude}
                  onPick={(code) =>
                    onChange(addSubject(catalog, plan, code, index), `Adicionada ao ${name}: ${nameOf(catalog, code)}.`)
                  }
                />
              )}
            </details>
          );
        })}
      </div>

      {limit === null && <UnknownLimit />}
      {full && <p className="semesters-limit">Este é o máximo de semestres do curso.</p>}
      <div ref={actions} className="semesters-actions">
        {!full && (
          <button type="button" className="primary" onClick={add}>
            Adicionar semestre
          </button>
        )}
        {last > 0 && (
          <button
            type="button"
            className="secondary"
            onClick={() => (lastCount > 0 ? askToRemove() : removeLast())}
          >
            Remover o {lastName}
          </button>
        )}
      </div>

      <dialog ref={dialog} className="dialog" aria-labelledby="remove-title" aria-describedby="remove-text">
        <h2 id="remove-title">Remover o {asked.name}?</h2>
        <p id="remove-text">
          {asked.count === 1 ? "A matéria dele sai do plano." : `As ${asked.count} matérias dele saem do plano.`}
        </p>
        <div className="dialog-actions">
          <button type="button" className="secondary" onClick={() => dialog.current?.close()}>
            Manter semestre
          </button>
          <button type="button" className="primary" onClick={removeLast}>
            Remover semestre
          </button>
        </div>
      </dialog>
    </section>
  );
}

type SubjectProps = {
  catalog: Catalog;
  plan: Plan;
  code: string;
  semester: number;
  issue: Issue | undefined;
  onMove(to: number): void;
  onRemove(): void;
};

function SemesterSubject({ catalog, plan, code, semester, issue, onMove, onRemove }: SubjectProps) {
  const name = nameOf(catalog, code);
  const { known, unknown } = semesterHours(catalog, [code]);
  const inCatalog = issue?.kind !== "unknown_subject";

  return (
    <li>
      <span className="subject-name">{name}</span>
      {inCatalog && (
        <span className="subject-meta">
          {code} · {unknown > 0 ? "carga não publicada" : `${known} h`}
        </span>
      )}
      {issue && <Warning>{issueText(catalog, issue)}</Warning>}
      <span className="subject-controls">
        <select
          aria-label={`Semestre de ${name}`}
          value={semester}
          onChange={(event) => onMove(Number(event.target.value))}
        >
          {plan.semesters.map((_, index) => (
            <option key={index} value={index}>
              {periodName(plan, index)}
            </option>
          ))}
        </select>
        <button type="button" className="quiet" aria-label={`Remover ${name}`} onClick={onRemove}>
          Remover
        </button>
      </span>
    </li>
  );
}

export function Chevron() {
  return (
    <svg className="chevron" aria-hidden="true" viewBox="0 0 24 24">
      <path d="M9 5l7 7-7 7" />
    </svg>
  );
}
