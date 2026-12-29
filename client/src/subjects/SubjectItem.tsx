import { memo, useState } from "react";
import { flushSync } from "react-dom";
import type { Catalog } from "../../../shared/types.ts";
import { nameOf } from "../home/facade.ts";
import type { Row } from "./search.ts";

type Props = {
  catalog: Catalog;
  row: Row;
  group: string;
  unlocks: string[];
  /** Some prerequisite of the pathway is not published, so `unlocks` may be missing subjects. */
  incomplete: boolean;
};

export const SubjectItem = memo(function SubjectItem(props: Props) {
  const { code, name, entry } = props.row;
  const hours = props.catalog.subjects[code]?.hours;
  // Built on the first opening and kept, so there is something to show while it closes.
  const [built, setBuilt] = useState(false);

  return (
    <li>
      <details className="subjects-item" onToggle={(event) => event.currentTarget.open && setBuilt(true)}>
        {/* Before the browser opens it, so the height has where to go. onToggle covers find in page. */}
        <summary onClick={() => flushSync(() => setBuilt(true))}>
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d="M9 5l7 7-7 7" />
          </svg>
          <span className="subjects-summary">
            <span className="subjects-name">{name}</span>
            <span className="subjects-meta">
              {code} · {hours == null ? "carga não publicada" : `${hours} h`} ·{" "}
              {entry.period === null ? props.group : `${entry.period}º período`}
            </span>
          </span>
        </summary>
        {/* Not built before: the list has almost 200 subjects. */}
        {built && <Details {...props} />}
      </details>
    </li>
  );
});

function Details({ catalog, row, group, unlocks, incomplete }: Props) {
  const subject = catalog.subjects[row.code];
  const { prerequisites } = row.entry;
  const list = (codes: string[]) => (
    <ul>
      {codes.map((code) => (
        <li key={code}>
          <span className="subjects-code">{code}</span> {nameOf(catalog, code)}
        </li>
      ))}
    </ul>
  );

  return (
    <dl className="subjects-details">
      <dt>Carga horária</dt>
      <dd>{subject?.hours == null ? "Carga horária não publicada" : `${subject.hours} h`}</dd>

      <dt>Grupo</dt>
      <dd>{group}</dd>

      <dt>Ementa</dt>
      <dd>{subject?.syllabus || "Ementa não publicada"}</dd>

      <dt>Pré-requisitos</dt>
      <dd>
        {prerequisites === null ? (
          <span className="subjects-warning">
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v6M12 16.5v.5" />
            </svg>
            Pré-requisito não publicado
          </span>
        ) : prerequisites.length === 0 ? (
          "Não tem pré-requisito"
        ) : (
          list(prerequisites)
        )}
      </dd>

      <dt>O que ela abre</dt>
      <dd>
        {unlocks.length > 0 ? (
          <>
            {list(unlocks)}
            {incomplete && (
              <p className="subjects-note">Pode haver outras: há matérias com pré-requisito não publicado.</p>
            )}
          </>
        ) : incomplete ? (
          "Nenhum pré-requisito publicado cita esta matéria. Há matérias sem essa informação."
        ) : (
          "Não é pré-requisito de outra matéria deste percurso."
        )}
      </dd>
    </dl>
  );
}
