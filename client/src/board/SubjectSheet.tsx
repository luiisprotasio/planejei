import { useId, type JSX } from "react";
import { isDone, placeSubject, setCompleted, takeSubject } from "../../../shared/plan.ts";
import type { Catalog, Pathway, Plan, Subject } from "../../../shared/types.ts";
import { nameOf } from "../home/facade.ts";
import { Warning } from "../plan/Warning.tsx";
import { columnCount, doneBefore, isPast, missingFor, periodLabel } from "./columns.ts";
import { Sheet } from "./Sheet.tsx";

type Props = {
  catalog: Catalog;
  pathway: Pathway;
  plan: Plan;
  code: string;
  column: number;
  onChange(next: Plan, message: string): void;
  onClose(): void;
};

const names = new Intl.ListFormat("pt-BR");

export function SubjectSheet({ catalog, pathway, plan, code, column, onChange, onClose }: Props): JSX.Element {
  const periodId = useId();
  // The code may come from a saved plan, so it may be anything.
  const subject = Object.hasOwn(catalog.subjects, code) ? catalog.subjects[code] : undefined;
  const entry = Object.hasOwn(pathway.subjects, code) ? pathway.subjects[code] : undefined;
  const name = nameOf(catalog, code);
  const list = (codes: string[]) => names.format(codes.map((each) => nameOf(catalog, each)));

  const checked = isDone(plan, code, column);
  // A topic done before and planned again is another time: there is nothing to check here.
  const doneElsewhere = !checked && !isPast(plan, column) && (plan.past ?? []).flat().includes(code) && plan.completed.includes(code);
  const missing = checked ? [] : missingFor(entry, doneBefore(plan, column));

  const required = Object.entries(pathway.subjects).filter(([, each]) => each.period !== null);
  const unlocks = required.filter(([, each]) => each.prerequisites?.includes(code)).map(([each]) => each);
  const someUnpublished = required.some(([, each]) => each.prerequisites === null);

  const hours = subject?.hours == null ? "carga não publicada" : `${subject.hours} h`;
  const kind = !entry ? "" : entry.period === null ? " · optativa" : ` · obrigatória do ${entry.period}º`;
  const current = plan.past?.length ?? 0;

  return (
    <Sheet title={name} subtitle={`${code} · ${hours}${kind}`} onClose={onClose}>
      {!entry && <p>Fora deste curso.</p>}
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

      <dl>
        <dt>Pré-requisitos</dt>
        <dd>
          {!entry?.prerequisites
            ? "Não publicados. Confira no SIGA."
            : entry.prerequisites.length === 0
              ? "Nenhum"
              : names.format(
                  entry.prerequisites.map(
                    (each) => `${nameOf(catalog, each)}${plan.completed.includes(each) ? " (✓ cursada)" : ""}`,
                  ),
                )}
        </dd>
        <dt>Ela libera</dt>
        <dd>
          {unlocks.length > 0 ? list(unlocks) : "Nenhuma obrigatória"}
          {someUnpublished && <small>Pode haver outras: há matérias com pré-requisito não publicado.</small>}
        </dd>
        <dt>Última oferta encontrada</dt>
        <dd>{lastOffer(catalog, code, subject)}</dd>
        <dt>Ementa</dt>
        <dd>
          {subject?.syllabus ?? "Não publicada."}
          <SyllabusLink catalog={catalog} source={subject?.syllabusSource} />
        </dd>
      </dl>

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
            // Taken first: placing a topic does not take the other one out, since it can repeat.
            const next = placeSubject(catalog, takeSubject(catalog, plan, code, column), code, target);
            onChange(next, `${name} foi para o ${periodLabel(target)}.`);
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
    </Sheet>
  );
}

/** The offers that we have are only of the DCC: for the others, nothing is said about not being offered. */
function lastOffer({ offerTerms }: Catalog, code: string, subject: Subject | undefined) {
  const last = [...(subject?.offers ?? [])].sort().at(-1);
  if (last) return last;
  if (!code.startsWith("DCC")) return "Sem informação. As ofertas que temos são só do DCC.";
  return `Não apareceu nas ofertas do DCC de ${offerTerms[0]} a ${offerTerms.at(-1)}.`;
}

/** Only an address that the catalog has. */
function SyllabusLink({ catalog, source }: { catalog: Catalog; source: string | undefined }) {
  if (!source || !Object.hasOwn(catalog.sources, source)) return null;
  return (
    <a href={catalog.sources[source]} target="_blank" rel="noopener">
      Abrir o documento com a ementa
    </a>
  );
}
