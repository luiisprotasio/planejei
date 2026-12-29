import { useMemo, useState, type CSSProperties, type FocusEvent } from "react";
import type { Catalog, Pathway } from "../../../shared/types.ts";
import { COLUMN, edgePoints, facadeLayout, nameOf, relations, STEP } from "./facade.ts";

const FIRST_PICK = "DCC221"; // Estrutura de Dados: in every course, with subjects before and after.

const list = new Intl.ListFormat("pt-BR");

/** Browsers leave a window cut when a small part of it already shows. With the mouse, moving it could lose the click. */
function showWhole({ currentTarget }: FocusEvent<HTMLElement>) {
  if (!currentTarget.matches(":focus-visible")) return;
  currentTarget.scrollIntoView({ behavior: "instant", block: "nearest", inline: "nearest" });
}

type Props = { catalog: Catalog; course: string; pathway: Pathway };

export function Facade({ catalog, course, pathway }: Props) {
  const [picked, setPicked] = useState(FIRST_PICK);
  // The windows come in one column after the other when the course changes, but not with the screen.
  const [shown, setShown] = useState({ course, changed: false });
  if (shown.course !== course) setShown({ course, changed: true });
  const layout = useMemo(() => facadeLayout(catalog, pathway), [catalog, pathway]);
  const { windows, rows, semesters, width, edges } = layout;
  const chosen =
    windows.find(({ code }) => code === picked) ??
    windows.find(({ code }) => code === FIRST_PICK) ??
    windows[0];
  if (!chosen) return null;
  const last = semesters.at(-1);

  const { before, after, unknown } = relations(layout, pathway, chosen.code);
  const names = (codes: string[]) => list.format(codes.map((code) => nameOf(catalog, code)));
  const state = (code: string) =>
    code === chosen.code ? "chosen" : before.includes(code) ? "before" : after.includes(code) ? "after" : undefined;

  // The lines appear from the first column that they touch to the last one.
  const columns = windows.filter(({ code }) => state(code)).map(({ column }) => column);
  const reveal = {
    "--start": `${((Math.min(...columns) * STEP + COLUMN) / width) * 100}%`,
    "--end": `${((Math.max(...columns) * STEP) / width) * 100}%`,
  } as CSSProperties;

  const path = (lines: [string, string][]) =>
    lines
      .map(([from, to]) => {
        const at = (code: string) => windows.find((window) => window.code === code)!;
        return `M${edgePoints(at(from), at(to)).map((point) => point.join(" ")).join("L")}`;
      })
      .join("");
  const inside = (codes: string[]) => (edge: [string, string]) => edge.every((code) => codes.includes(code));
  const [toChosen, fromChosen] = [inside([...before, chosen.code]), inside([chosen.code, ...after])];

  return (
    <>
      <div className="facade" role="region" aria-label={`Matérias do 1º ao ${last}º semestre`} tabIndex={0}>
        <div className="facade-building" style={{ "--width": `${width / 16}rem`, "--columns": semesters.length } as CSSProperties}>
          <div className="facade-slab" />
          <div
            className="facade-grid"
            style={{ gridTemplateRows: `auto repeat(${rows}, minmax(6rem, 1fr))` }}
            data-changed={shown.changed || undefined}
          >
            {/* The new keys start the animations again, from CSS. */}
            <svg key={course} aria-hidden="true" viewBox={`0 0 ${width} ${rows}`} preserveAspectRatio="none">
              <path d={path(edges)} />
            </svg>
            <svg
              key={`${course}/${chosen.code}`}
              className="active"
              style={reveal}
              aria-hidden="true"
              viewBox={`0 0 ${width} ${rows}`}
              preserveAspectRatio="none"
            >
              <path d={path(edges.filter((edge) => toChosen(edge) || fromChosen(edge)))} />
            </svg>
            {semesters.map((semester, column) => (
              <div
                key={`${course}/${semester}`}
                className="facade-column"
                style={{ "--column": column } as CSSProperties}
                role="group"
                aria-labelledby={`semester-${semester}`}
              >
                <span id={`semester-${semester}`} className="facade-semester">
                  {semester}º semestre
                </span>
                {Array.from({ length: rows }, (_, row) => {
                  const cell = windows.find((window) => window.column === column && window.row === row);
                  if (!cell) return <div key={row} className="facade-window" />;
                  return (
                    <button
                      key={cell.code}
                      type="button"
                      className="facade-window"
                      data-state={state(cell.code)}
                      aria-pressed={cell === chosen}
                      onFocus={showWhole}
                      onClick={() => setPicked(cell.code)}
                    >
                      <span className="facade-code">{cell.code}</span> <span>{cell.name}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="facade-slab" />
          <div className="facade-pillars" aria-hidden="true">
            {Array.from({ length: semesters.length + 1 }, (_, index) => (
              <i key={index} />
            ))}
          </div>
          <div className="facade-ground" />
        </div>
      </div>
      <div className="facade-details" aria-live="polite" aria-atomic="true">
        {/* One new node for each choice: it fades in, and a screen reader reads it once. */}
        <div key={`${course}/${chosen.code}`} className="facade-text">
          <p className="facade-chosen">{chosen.name}</p>
          <p>
            {unknown
              ? "Pré-requisito não publicado; confira com o colegiado."
              : before.length > 0
                ? `Antes dela: ${names(before)}.`
                : "Não tem pré-requisito."}{" "}
            {after.length > 0
              ? `Ela abre caminho para ${names(after)}.`
              : `Até o ${last}º semestre, nenhuma obrigatória depende dela.`}
          </p>
        </div>
      </div>
    </>
  );
}
