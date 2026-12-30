import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { regularPast, semesterHours } from "../../../shared/plan.ts";
import type { Catalog } from "../../../shared/types.ts";
import { nameOf } from "../home/facade.ts";
import { hoursText } from "../plan/labels.ts";
import { Notice } from "../plan/Notice.tsx";
import { SubjectPicker } from "../plan/SubjectPicker.tsx";
import { setupOf, type Answers, type Chosen } from "./answers.ts";
import { Curriculum, gridName } from "./Curriculum.tsx";
import { Slide } from "./Slide.tsx";

type Props = {
  catalog: Catalog;
  answers: Answers;
  onPastChange(past: string[][]): void;
  onCurriculumChange(chosen: Chosen): void;
  onConfirm(): void;
  onBack(): void;
};

/** `undo` has what there was before, and the button that made the change. */
type Note = { id: number; text: string; undo?: { past: string[][]; control: string } };

const label = (index: number) => `${index + 1}º período`;
/** The order inside a period means nothing. */
const contentOf = (past: string[][]) => JSON.stringify(past.map((codes) => [...codes].sort()));

export function Review({ catalog, answers, onPastChange, onCurriculumChange, onConfirm, onBack }: Props) {
  const past = answers.past!;
  const chosen = answers.chosen!;
  const { version, pathway } = useMemo(() => {
    const version = catalog.courses
      .find(({ id }) => id === chosen.course)!
      .versions.find(({ id }) => id === chosen.version)!;
    return { version, pathway: version.pathways.find(({ id }) => id === chosen.pathway)! };
  }, [catalog, chosen]);
  const edited = contentOf(past) !== contentOf(regularPast(catalog, setupOf(answers)));

  const [note, setNote] = useState<Note>({ id: 0, text: "" });
  // The period that receives the subject, and the last one that it got from the open dialog.
  const [target, setTarget] = useState<number | null>(null);
  const [picked, setPicked] = useState("");
  const [pending, setPending] = useState<Chosen | null>(null);
  const picker = useRef<HTMLDialogElement>(null);
  const redo = useRef<HTMLDialogElement>(null);

  // The pressed button may be gone, so the keyboard goes on from the closest one.
  const focus = useRef<string>(null);
  useLayoutEffect(() => {
    if (focus.current) document.getElementById(focus.current)?.focus();
    focus.current = null;
  });

  function change(next: string[][], text: string, control: string, focusNext: string | null) {
    focus.current = focusNext;
    onPastChange(next);
    setNote(({ id }) => ({ id: id + 1, text, undo: { past, control } }));
  }

  function take(period: number, index: number) {
    const left = past[period]!.filter((_, other) => other !== index);
    change(
      past.map((codes, other) => (other === period ? left : codes)),
      `${nameOf(catalog, past[period]![index]!)} saiu.`,
      `take-${period}-${index}`,
      left.length > 0 ? `take-${period}-${Math.min(index, left.length - 1)}` : `add-${period}`,
    );
  }

  function drop(period: number) {
    const next = past.filter((_, other) => other !== period);
    change(
      next,
      `Tirei o ${label(period)}.${period < next.length ? " Os outros foram renumerados." : ""}`,
      `drop-${period}`,
      next.length > 0 ? `drop-${Math.min(period, next.length - 1)}` : "add-period",
    );
  }

  function addPeriod() {
    change([...past, []], `Acrescentei o ${label(past.length)}.`, "add-period", `add-${past.length}`);
  }

  function add(code: string) {
    const text = `${nameOf(catalog, code)} entrou no ${label(target!)}.`;
    // The search keeps the focus, for the next one.
    change(
      past.map((codes, other) => (other === target ? [...codes, code] : codes)),
      text,
      `add-${target}`,
      null,
    );
    setPicked(text);
  }

  function undo({ past: before, control }: NonNullable<Note["undo"]>) {
    focus.current = control;
    onPastChange(before);
    setNote(({ id }) => ({ id: id + 1, text: "Desfeito." }));
  }

  function changeCurriculum(next: Chosen) {
    onCurriculumChange(next);
    setNote(({ id }) => ({ id: id + 1, text: "Refiz os períodos com essa grade." }));
  }

  const isTopic = (code: string) => Object.hasOwn(catalog.subjects, code) && catalog.subjects[code]!.isTopic;

  return (
    <>
      <h1 className="start-title" tabIndex={-1}>
        Foi assim que você cursou?
      </h1>
      <p className="start-intro">
        Preenchi com a grade {gridName(catalog, chosen)}. Mude o que foi diferente para eu liberar as matérias certas.
      </p>
      <Curriculum
        catalog={catalog}
        chosen={chosen}
        onChange={(next) => {
          if (!edited) return changeCurriculum(next);
          setPending(next);
          redo.current?.showModal();
        }}
      />
      {version.startUnknown && (
        <Notice>
          O currículo {version.id} é novo, e não encontrei a partir de quando ele vale. Confira com o colegiado se ele é o
          seu.
        </Notice>
      )}

      <Slide className="review">
        {past.map((codes, period) => (
          <section key={period} className="review-period" aria-labelledby={`period-${period}`} data-slide={`period-${period}`}>
            <div className="review-top">
              <h2 id={`period-${period}`}>
                {label(period)}
                <small>{hoursText(semesterHours(catalog, codes))}</small>
              </h2>
              <Remove id={`drop-${period}`} name={`o ${label(period)}`} onClick={() => drop(period)} />
            </div>
            <ul>
              {codes.map((code, index) => {
                // Only a topic can be here twice.
                const name = isTopic(code) ? `${code}/${period}/${index}` : code;
                return (
                  <li key={name} data-slide={name}>
                    <span>{nameOf(catalog, code)}</span>
                    <Remove
                      id={`take-${period}-${index}`}
                      name={`${nameOf(catalog, code)} do ${label(period)}`}
                      onClick={() => take(period, index)}
                    />
                  </li>
                );
              })}
            </ul>
            <button
              id={`add-${period}`}
              type="button"
              className="review-add"
              aria-label={`Adicionar matéria ao ${label(period)}`}
              onClick={() => {
                flushSync(() => {
                  setTarget(period);
                  setPicked("");
                });
                picker.current?.showModal();
                picker.current?.querySelector("input")?.focus();
              }}
            >
              Adicionar matéria
            </button>
          </section>
        ))}
        <button id="add-period" type="button" className="review-add review-new" data-slide="new" onClick={addPeriod}>
          Adicionar período cursado
        </button>
      </Slide>

      <div className="review-end">
        <p>
          Depois disso, você está no <b>{label(past.length)}</b>.
        </p>
        <div className="review-note">
          <p role="status">
            {/* A new key makes the same text be read again. */}
            <span key={note.id}>{note.text}</span>
          </p>
          {note.undo && (
            <button type="button" className="start-back pop" onClick={() => undo(note.undo!)}>
              Desfazer
            </button>
          )}
        </div>
        <div className="start-actions">
          <button type="button" className="start-back" onClick={onBack}>
            Voltar
          </button>
          <button type="button" className="primary" onClick={onConfirm}>
            {edited ? "Confirmar" : "Cursei assim"}
          </button>
        </div>
      </div>

      <dialog ref={picker} className="dialog review-picker" aria-labelledby="review-picker-title">
        <div className="review-top">
          <h2 id="review-picker-title">
            Adicionar matéria
            <small>{target !== null && `No ${label(target)}`}</small>
          </h2>
          <Close onClick={() => picker.current?.close()} />
        </div>
        <p role="status">
          <span key={note.id}>{picked}</span>
        </p>
        {target !== null && (
          <SubjectPicker
            key={target}
            catalog={catalog}
            pathway={pathway}
            exclude={past.flat().filter((code) => !isTopic(code))}
            excludedText="O que você buscou já está em um dos períodos."
            allExcludedText="Todas as matérias já estão em um dos períodos."
            onPick={add}
          />
        )}
      </dialog>

      {/* Always here, so it can fade out. */}
      <dialog ref={redo} className="dialog" aria-labelledby="review-redo-title" aria-describedby="review-redo-text">
        <h2 id="review-redo-title">Refazer os períodos?</h2>
        <p id="review-redo-text">
          Vou preencher de novo com {pending && pending.version !== version.id ? "o outro currículo" : "o outro percurso"}.
          O que você mudou aqui se perde.
        </p>
        <div className="dialog-actions">
          <button type="button" className="secondary" onClick={() => redo.current?.close()}>
            Manter como está
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => {
              redo.current?.close();
              changeCurriculum(pending!);
            }}
          >
            Trocar e refazer
          </button>
        </div>
      </dialog>
    </>
  );
}

function Cross() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

function Remove({ id, name, onClick }: { id: string; name: string; onClick(): void }) {
  return (
    <button id={id} type="button" className="review-icon" aria-label={`Tirar ${name}`} onClick={onClick}>
      <Cross />
    </button>
  );
}

function Close({ onClick }: { onClick(): void }) {
  return (
    <button type="button" className="review-icon" aria-label="Fechar" onClick={onClick}>
      <Cross />
    </button>
  );
}
