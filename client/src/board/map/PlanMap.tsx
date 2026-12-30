import { type RefObject, useLayoutEffect, useRef, useState } from "react";
import { isDone } from "../../../../shared/plan.ts";
import type { Catalog, Pathway, Plan } from "../../../../shared/types.ts";
import { nameOf } from "../../home/facade.ts";
import { generalCoreName } from "../../plan/issues.ts";
import { Warning } from "../../plan/Warning.tsx";
import { reducedMotion } from "../../subjects/motion.ts";
import { Arrows } from "../Arrows.tsx";
import type { Link } from "../arrows.ts";
import { periodLabel } from "../columns.ts";
import { downPaths } from "./downPaths.ts";
import "./planMap.css";

const names = new Intl.ListFormat("pt-BR");

type Props = {
  catalog: Catalog;
  plan: Plan;
  pathway: Pathway;
  columns: string[][];
  current: number;
  mapRef: RefObject<HTMLDivElement | null>;
  /** `on`: comes before the selected subject. */
  links: Link[];
  /** Prerequisites of the selected subject, all the way back, that are not in the plan. */
  missing: string[];
  selected: string | null;
  warningOf(code: string, column: number): string | null;
  onSelect(code: string | null): void;
  onOpen(code: string, column: number): void;
};

/** What the subject opens, all the way ahead. */
function linksAfter(links: Link[], code: string) {
  const found = new Set<Link>();
  const reached = new Set([code]);
  for (const from of reached) {
    for (const link of links) {
      if (link.from !== from || link.ghost) continue;
      found.add(link);
      reached.add(link.to);
    }
  }
  return found;
}

export function PlanMap({
  catalog,
  plan,
  pathway,
  columns,
  current,
  mapRef,
  links,
  missing,
  selected,
  warningOf,
  onSelect,
  onOpen,
}: Props) {
  const panel = useRef<HTMLDivElement>(null);
  /** A topic can be in two periods. */
  const [tapped, setTapped] = useState(0);
  const holds = (codes: string[] | undefined) => selected !== null && codes !== undefined && codes.includes(selected);
  const column = holds(columns[tapped]) ? tapped : columns.findIndex(holds);
  const shown = column < 0 ? null : selected;

  const after = shown === null ? new Set<Link>() : linksAfter(links, shown);
  const drawn = links.map((link) => (after.has(link) ? { ...link, on: true } : link));
  const lit = new Set(drawn.flatMap((link) => (link.on ? [link.from, link.to] : [])));

  const cellAt = (code: string, period: number) =>
    [...(mapRef.current?.querySelectorAll<HTMLElement>(`[data-column="${period}"] [data-subject]`) ?? [])].find(
      (cell) => cell.dataset.subject === code,
    );

  // The panel must not cover the subject it is about.
  useLayoutEffect(() => {
    const cell = shown === null ? undefined : cellAt(shown, column);
    if (!cell || !panel.current) return;
    const covered = cell.getBoundingClientRect().bottom + 16 - panel.current.getBoundingClientRect().top;
    if (covered > 0) window.scrollBy?.({ top: covered, behavior: reducedMotion() ? "auto" : "smooth" });
  }, [shown, column]);

  return (
    <div
      className="map-view"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || shown === null) return;
        cellAt(shown, column)?.focus({ preventScroll: true });
        onSelect(null);
      }}
    >
      <div ref={mapRef} className="plan-map">
        <Arrows board={mapRef} links={drawn} paths={downPaths} />
        {columns.map((codes, period) => {
          const name = periodLabel(period);
          return (
            <section key={period} className="map-period" data-column={period} aria-label={name} tabIndex={-1}>
              <h3 className="map-label" aria-label={period === current ? `${name}, agora` : name}>
                <span>{period + 1}º</span>
                {period === current && <span className="map-now">agora</span>}
              </h3>
              {codes.length === 0 ? (
                <p className="map-empty">Sem matérias</p>
              ) : (
                <ul>
                  {codes.map((code, position) => {
                    const done = isDone(plan, code, period);
                    const warning = warningOf(code, period);
                    const [, letters, digits] = /^(\D+)(\d.*)$/.exec(code) ?? [null, "", code];
                    const chosen = code === shown && period === column;
                    return (
                      <li key={`${code}/${codes.slice(0, position).filter((other) => other === code).length}`}>
                        <button
                          type="button"
                          className={`map-cell${done ? " done" : ""}${lit.has(code) ? " path" : ""}${chosen ? " sel" : ""}`}
                          data-subject={code}
                          aria-pressed={chosen}
                          aria-label={[nameOf(catalog, code), code, name, done && "cursada", warning && "com aviso"]
                            .filter(Boolean)
                            .join(", ")}
                          onClick={() => {
                            setTapped(period);
                            onSelect(chosen ? null : code);
                          }}
                        >
                          <span className="map-letters">{letters}</span>
                          <span className="map-digits">{digits}</span>
                          {(done || warning) && (
                            <svg className={`map-mark${done ? "" : " warning-mark"}`} aria-hidden="true" viewBox="0 0 24 24">
                              <path d={done ? "M4 12.5l5.5 5.5L20 7" : "M12 4v10M12 19v1"} />
                            </svg>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>
      <div aria-live="polite">
        {shown !== null && (
          <div ref={panel} className="map-panel">
            <Details
              catalog={catalog}
              plan={plan}
              pathway={pathway}
              columns={columns}
              code={shown}
              column={column}
              missing={missing}
              warning={warningOf(shown, column)}
            />
            <button type="button" className="secondary" onClick={() => onOpen(shown, column)}>
              Ver matéria
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

type DetailsProps = Pick<Props, "catalog" | "plan" | "pathway" | "columns" | "missing"> & {
  code: string;
  column: number;
  warning: string | null;
};

function Details({ catalog, plan, pathway, columns, code, column, missing, warning }: DetailsProps) {
  const subject = Object.hasOwn(catalog.subjects, code) ? catalog.subjects[code]! : undefined;
  const entry = Object.hasOwn(pathway.subjects, code) ? pathway.subjects[code]! : undefined;
  const listed = (codes: string[]) => names.format(codes.map((each) => nameOf(catalog, each)));
  const generalCore = generalCoreName(catalog, pathway, code);
  const needs = entry?.prerequisites;
  const opens = [...new Set(columns.flat())].filter(
    (each) => Object.hasOwn(pathway.subjects, each) && pathway.subjects[each]!.prerequisites?.includes(code),
  );
  return (
    <div className="map-details">
      <p className="map-name">{nameOf(catalog, code)}</p>
      <p>
        {code} · {subject?.hours == null ? "carga não publicada" : `${subject.hours} h`} · {periodLabel(column)}
        {generalCore && ` · ${generalCore}`}
        {isDone(plan, code, column) && " · cursada"}
      </p>
      {warning && <Warning>{warning}</Warning>}
      {/* Out of the curriculum, the warning already says why nothing is known. */}
      {entry && !(needs == null && warning) && (
        <p>
          {needs == null
            ? "Pré-requisito não publicado."
            : needs.length === 0
              ? "Não pede pré-requisito."
              : `Precisa de ${listed(needs)}.`}
        </p>
      )}
      {missing.length > 0 && <p>Fora do plano: {listed(missing)}.</p>}
      {opens.length > 0 && <p>Libera {listed(opens)}.</p>}
    </div>
  );
}
