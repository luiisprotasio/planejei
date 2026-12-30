import { type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { canRemovePeriod, isDone, semesterHours } from "../../../shared/plan.ts";
import type { Catalog, Plan } from "../../../shared/types.ts";
import { nameOf } from "../home/facade.ts";
import { CORE } from "../plan/core.ts";
import { IntendedCourseInvite } from "../plan/IntendedCourse.tsx";
import { count, hoursText } from "../plan/labels.ts";
import { Warning } from "../plan/Warning.tsx";
import { periodLabel } from "./columns.ts";
import { startMobileCardDrag, startMobilePeriodDrag } from "./mobileDrag.ts";
import "./mobileList.css";

export type MobileView = "list" | "map";

const VIEW_KEY = "planejei.view";

export function readMobileView(): MobileView {
  try {
    return localStorage.getItem(VIEW_KEY) === "map" ? "map" : "list";
  } catch {
    return "list";
  }
}

export function saveMobileView(view: MobileView) {
  try {
    localStorage.setItem(VIEW_KEY, view);
  } catch {
    // Private browsing or full storage.
  }
}

type Props = {
  catalog: Catalog;
  plan: Plan;
  columns: string[][];
  current: number;
  listRef: RefObject<HTMLDivElement | null>;
  openPeriods: ReadonlySet<number>;
  moveMenu: number | null;
  shownMoveMenu: { value: number | null; leaving: boolean };
  dragged: RefObject<boolean>;
  warningOf(code: string, column: number): string | null;
  onTogglePeriod(column: number): void;
  onEnsureOpen(column: number): void;
  onSetMoveMenu(column: number | null): void;
  onOpenCard(code: string, column: number): void;
  onOpenAdd(column: number): void;
  onDropCard(code: string, from: number, to: number): void;
  onMovePeriod(from: number, to: number): void;
  onEmptyPeriod(column: number): void;
  onRemovePeriod(column: number): void;
  onFocusIntended(): void;
};

export function MobileList({
  catalog,
  plan,
  columns,
  current,
  listRef,
  openPeriods,
  moveMenu,
  shownMoveMenu,
  dragged,
  warningOf,
  onTogglePeriod,
  onEnsureOpen,
  onSetMoveMenu,
  onOpenCard,
  onOpenAdd,
  onDropCard,
  onMovePeriod,
  onEmptyPeriod,
  onRemovePeriod,
  onFocusIntended,
}: Props) {
  const handleOf = (column: number) =>
    listRef.current?.querySelector<HTMLElement>(`[data-column="${column}"] .kol-handle`);

  function pressPeriodHandle(event: ReactPointerEvent<HTMLElement>, column: number) {
    const listEl = listRef.current;
    const sectionEl = listEl?.querySelector<HTMLElement>(`[data-column="${column}"]`);
    if (!listEl || !sectionEl) return;
    startMobilePeriodDrag(event.nativeEvent, sectionEl, listEl, column, {
      dragged: () => {
        dragged.current = true;
        onSetMoveMenu(null);
        setTimeout(() => (dragged.current = false));
      },
      drop: (to) => {
        if (to !== column) onMovePeriod(column, to);
      },
    });
  }

  function pressCardHandle(event: ReactPointerEvent<HTMLElement>, code: string, column: number) {
    const listEl = listRef.current;
    const rowEl = event.currentTarget.closest<HTMLElement>(".ml-row");
    if (!listEl || !rowEl) return;
    startMobileCardDrag(event.nativeEvent, rowEl, listEl, {
      openPeriod: onEnsureOpen,
      dragged: () => {
        dragged.current = true;
        setTimeout(() => (dragged.current = false));
      },
      drop: (to) => {
        if (to !== column) {
          onEnsureOpen(to);
          onDropCard(code, column, to);
        }
      },
    });
  }

  return (
    <div ref={listRef} className="ml-list">
      {columns.map((codes, column) => {
        const name = periodLabel(column);
        const isOpen = openPeriods.has(column);
        const movable = columns.length > 1;
        const emptiable = codes.length > 0;
        const removable = canRemovePeriod(catalog, plan, column);
        const hasMenu = movable || emptiable || removable;
        const menuHere = shownMoveMenu.value === column;
        const menuLeaving = menuHere && shownMoveMenu.leaving;
        const panelId = `ml-panel-${column}`;

        return (
          <section
            key={column}
            className={`ml-period${isOpen ? " open" : ""}`}
            data-column={column}
            data-open={isOpen ? "true" : "false"}
            aria-label={name}
            tabIndex={-1}
          >
            <div className="ml-head">
              {hasMenu && (
                <div
                  className="kol-move"
                  onKeyDown={(event) => {
                    if (event.key === "Escape" && moveMenu === column) {
                      onSetMoveMenu(null);
                      handleOf(column)?.focus();
                    }
                  }}
                  onBlur={(event) => {
                    if (moveMenu === column && !event.currentTarget.contains(event.relatedTarget as Node | null)) {
                      onSetMoveMenu(null);
                    }
                  }}
                >
                  <button
                    type="button"
                    className="kol-handle ml-handle"
                    aria-label={movable ? `Mover o ${name}` : `Opções do ${name}`}
                    aria-expanded={moveMenu === column}
                    onPointerDown={(event) => {
                      if (movable) pressPeriodHandle(event, column);
                    }}
                    onClick={() => {
                      if (dragged.current) return;
                      onSetMoveMenu(moveMenu === column ? null : column);
                    }}
                  >
                    <svg aria-hidden="true" viewBox="0 0 24 24">
                      <circle cx="9" cy="6" r="1.5" />
                      <circle cx="15" cy="6" r="1.5" />
                      <circle cx="9" cy="12" r="1.5" />
                      <circle cx="15" cy="12" r="1.5" />
                      <circle cx="9" cy="18" r="1.5" />
                      <circle cx="15" cy="18" r="1.5" />
                    </svg>
                  </button>
                  {menuHere && (
                    <div
                      className={`kol-move-menu${menuLeaving ? " pop-out" : ""}`}
                      inert={menuLeaving}
                      aria-hidden={menuLeaving || undefined}
                    >
                      {movable && (
                        <>
                          <button
                            type="button"
                            className="secondary pop"
                            disabled={column === 0}
                            tabIndex={menuLeaving ? -1 : undefined}
                            onClick={() => onMovePeriod(column, column - 1)}
                          >
                            Mover para antes
                          </button>
                          <button
                            type="button"
                            className="secondary pop"
                            style={{ ["--pop-delay" as string]: "35ms" }}
                            disabled={column === columns.length - 1}
                            tabIndex={menuLeaving ? -1 : undefined}
                            onClick={() => onMovePeriod(column, column + 1)}
                          >
                            Mover para depois
                          </button>
                        </>
                      )}
                      {movable && (emptiable || removable) && <hr className="kol-move-sep" />}
                      {emptiable && (
                        <button
                          type="button"
                          className="secondary pop"
                          style={{ ["--pop-delay" as string]: movable ? "70ms" : "0ms" }}
                          tabIndex={menuLeaving ? -1 : undefined}
                          onClick={() => onEmptyPeriod(column)}
                        >
                          Esvaziar período
                        </button>
                      )}
                      {removable && (
                        <button
                          type="button"
                          className="secondary kol-delete pop"
                          style={{ ["--pop-delay" as string]: `${((movable ? 2 : 0) + (emptiable ? 1 : 0)) * 35}ms` }}
                          tabIndex={menuLeaving ? -1 : undefined}
                          onClick={() => onRemovePeriod(column)}
                        >
                          Excluir período
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                className="ml-toggle"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => onTogglePeriod(column)}
              >
                <span className="ml-title">
                  <span>{name}</span>
                  {column === current && <span className="ml-now">agora</span>}
                </span>
                <span className="ml-meta">
                  <span data-number>
                    {count(codes.length, "matéria", "matérias")} · {hoursText(semesterHours(catalog, codes))}
                  </span>
                  <svg className="ml-chevron" aria-hidden="true" viewBox="0 0 16 16">
                    {isOpen ? <path d="M3 6l5 5 5-5" /> : <path d="M6 3l5 5-5 5" />}
                  </svg>
                </span>
              </button>
            </div>

            {isOpen && (
              <div id={panelId} className="ml-body">
                {codes.length > 0 && (
                  <ul className="ml-cards">
                    {codes.map((code, position) => {
                      const done = isDone(plan, code, column);
                      const warning = warningOf(code, column);
                      const inCatalog = Object.hasOwn(catalog.subjects, code);
                      const hours = inCatalog ? catalog.subjects[code]!.hours : null;
                      return (
                        <li
                          key={`${code}/${codes.slice(0, position).filter((other) => other === code).length}`}
                          className={`ml-row${done ? " done" : ""}`}
                        >
                          <span
                            className="ml-card-handle"
                            aria-hidden="true"
                            onPointerDown={(event) => pressCardHandle(event, code, column)}
                          >
                            <svg viewBox="0 0 24 24">
                              <circle cx="9" cy="6" r="1.5" />
                              <circle cx="15" cy="6" r="1.5" />
                              <circle cx="9" cy="12" r="1.5" />
                              <circle cx="15" cy="12" r="1.5" />
                              <circle cx="9" cy="18" r="1.5" />
                              <circle cx="15" cy="18" r="1.5" />
                            </svg>
                          </span>
                          <button
                            type="button"
                            className="ml-card"
                            data-subject={code}
                            onClick={() => onOpenCard(code, column)}
                          >
                            <span className="ml-card-text">
                              <span className="kard-name">{nameOf(catalog, code)}</span>
                              {warning && <Warning>{warning}</Warning>}
                              <span className="kard-meta">
                                {code} · {hours === null ? "carga não publicada" : `${hours} h`}
                              </span>
                              {done ? (
                                <span className="kard-state">
                                  <svg aria-hidden="true" viewBox="0 0 24 24">
                                    <path d="M4 12.5l5.5 5.5L20 7" />
                                  </svg>
                                  Cursada
                                </span>
                              ) : (
                                column < current && <span className="kard-state">Não cursada</span>
                              )}
                            </span>
                            <svg className="ml-chevron" aria-hidden="true" viewBox="0 0 16 16">
                              <path d="M6 3l5 5-5 5" />
                            </svg>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <button
                  type="button"
                  className="kol-add"
                  aria-label={`Adicionar matéria ao ${name}`}
                  onClick={() => onOpenAdd(column)}
                >
                  Adicionar
                </button>
              </div>
            )}
          </section>
        );
      })}
      {plan.course === CORE && <IntendedCourseInvite onChoose={onFocusIntended} />}
    </div>
  );
}
