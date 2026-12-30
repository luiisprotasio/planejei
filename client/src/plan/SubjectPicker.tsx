import { useId, useMemo, useRef, useState } from "react";
import { semesterHours } from "../../../shared/plan.ts";
import type { Catalog, Pathway } from "../../../shared/types.ts";
import { filterRows, pathwayRows } from "../subjects/search.ts";
import "./picker.css";

type Props = {
  catalog: Catalog;
  pathway: Pathway;
  exclude: string[];
  /** When everything found is in `exclude`. */
  excludedText?: string;
  /** The same, when nothing was searched: there is nothing left to add. */
  allExcludedText?: string;
  onPick(code: string): void;
};

const IN_PLAN = "O que você buscou já está no plano ou entre as cursadas.";
const ALL_IN_PLAN = "Todas as matérias já estão no plano ou entre as cursadas.";

const SHOWN = 8;

export function SubjectPicker({
  catalog,
  pathway,
  exclude,
  excludedText = IN_PLAN,
  allExcludedText = ALL_IN_PLAN,
  onPick,
}: Props) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const rows = useMemo(() => pathwayRows(catalog, pathway), [catalog, pathway]);

  const found = filterRows(rows, query, "all");
  const available = found.filter(({ code }) => !exclude.includes(code));
  const visible = available.slice(0, SHOWN);

  function pick(code: string) {
    onPick(code);
    // The chosen subject leaves the list, so the keyboard goes back to the field.
    setQuery("");
    input.current?.focus();
  }

  return (
    <div className="picker">
      <div className="field">
        <label htmlFor={id}>Buscar por nome ou código</label>
        <input
          ref={input}
          id={id}
          type="search"
          value={query}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <p className="picker-count" aria-live="polite">
        {available.length > SHOWN
          ? `Mostrando ${SHOWN} de ${available.length}. Digite para achar outras.`
          : available.length > 0
            ? `${available.length} ${available.length === 1 ? "matéria" : "matérias"}`
            : found.length > 0
              ? query
                ? excludedText
                : allExcludedText
              : "Nenhuma matéria encontrada."}
      </p>
      {visible.length > 0 && (
        <ul className="picker-list">
          {visible.map(({ code, name, entry }) => {
            const { known, unknown } = semesterHours(catalog, [code]);
            const where =
              entry.period === null
                ? (pathway.groups.find((group) => group.id === entry.group)?.name ?? entry.group)
                : `${entry.period}º período`;
            return (
              <li key={code}>
                <button type="button" onClick={() => pick(code)}>
                  <svg aria-hidden="true" viewBox="0 0 24 24">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                  <span>
                    <span className="subject-name">{name}</span>{" "}
                    <span className="subject-meta">
                      {code} · {where} · {unknown > 0 ? "carga não publicada" : `${known} h`}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
