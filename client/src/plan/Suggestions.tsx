import { useLayoutEffect, useMemo, useRef, useState, type JSX, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { studentAt } from "../../../shared/plan.ts";
import { recommend } from "../../../shared/recommend.ts";
import type { Catalog, Plan, Profile, Result, Suggestion } from "../../../shared/types.ts";
import { nameOf } from "../home/facade.ts";
import { animate, duration, reducedMotion } from "../subjects/motion.ts";
import { count, periodName } from "./labels.ts";
import { Notice } from "./Notice.tsx";
import { Chevron } from "./Semesters.tsx";
import { areas, needsReview, themes } from "./suggestionsData.ts";
import { Warning } from "./Warning.tsx";
import "./suggestions.css";

type Props = {
  catalog: Catalog;
  profiles: Profile[];
  plan: Plan;
  onAdd(code: string, semester: number): void;
};

const PAGE = 10;
const THEMES = 3;
const UNPUBLISHED = "Pré-requisito não publicado; confira com o colegiado.";
const names = new Intl.ListFormat("pt-BR");
// In ms. An accepted suggestion is in its place again within LIMIT.
const LIMIT = 300;
const STAGGER = 30;
const ENTERING = 6;
const LISTED = "[data-list] li[data-code]";
// Everything that a shorter list may push up.
const MOVABLE = `:scope > :is(.notice, .suggestions-invite, .suggestions-blocked), [data-list] > :not(ul), ${LISTED}`;

export function Suggestions({ catalog, profiles, plan, onAdd }: Props): JSX.Element | null {
  const root = useRef<HTMLElement>(null);
  const focusAfterAdd = useRef<{ list: string; index: number } | null>(null);
  const accepted = useRef<Accepted | null>(null);
  const ghosts = useRef<HTMLDivElement>(null);
  const moving = useRef<Animation[]>([]);
  const chose = useRef(false);
  const [selected, setSelected] = useState(0);
  // The selected semester may have been removed.
  const semester = Math.min(selected, plan.semesters.length - 1);

  const pathway = catalog.courses
    .find(({ id }) => id === plan.course)
    ?.versions.find(({ id }) => id === plan.version)
    ?.pathways.find(({ id }) => id === plan.pathway);
  const chosen = plan.profiles.filter((id) => profiles.some((profile) => profile.id === id));
  // The function needs an area. Without one, any of them gives the same required subjects.
  const asked = chosen.length > 0 ? chosen : profiles.slice(0, 1).map(({ id }) => id);

  const result = useMemo(
    () =>
      pathway && asked.length > 0
        ? recommend(catalog, areas, profiles, { ...studentAt(plan, semester), profiles: asked })
        : null,
    [catalog, profiles, plan, semester, pathway, asked.join()],
  );

  useLayoutEffect(() => {
    const target = focusAfterAdd.current;
    if (!target) return;
    focusAfterAdd.current = null;
    const list = root.current?.querySelector(`[data-list="${target.list}"]`);
    const buttons = list?.querySelectorAll<HTMLButtonElement>("button[data-add]") ?? [];
    // The same place in the list, the one before at the end, or the title when none is left.
    (buttons[Math.min(target.index, buttons.length - 1)] ?? list?.querySelector("h3"))?.focus();

    // The keyboard first: the motion comes after and holds nothing back.
    const before = accepted.current;
    accepted.current = null;
    if (!before || !root.current || !ghosts.current) return;
    moving.current.forEach((animation) => animation.cancel());
    moving.current = slide(root.current, before.places);
    fadeOut(ghosts.current, before.ghost);
  }, [plan]);

  useLayoutEffect(() => {
    if (!chose.current || !root.current) return;
    chose.current = false;
    moving.current.forEach((animation) => animation.cancel());
    moving.current = enterInTurn(root.current);
  }, [semester]);

  if (!pathway || !result) return null;

  const period = periodName(plan, semester);

  function addButton(list: string, index: number, code: string, name: string) {
    return (
      <button
        type="button"
        className="quiet"
        data-add
        aria-label={`Adicionar ${name} ao ${period}`}
        onClick={(event) => {
          // Set before: the plan may change before onAdd returns.
          focusAfterAdd.current = { list, index };
          const item = event.currentTarget.closest("li");
          if (root.current && item && !reducedMotion()) {
            accepted.current = { places: placesIn(root.current), ghost: ghostOf(root.current, item) };
          }
          onAdd(code, semester);
        }}
      >
        Adicionar
      </button>
    );
  }

  const requiredItem = ({ code, period, missing }: Result["required"][number], index: number) => {
    const name = nameOf(catalog, code);
    const unpublished = pathway.subjects[code]?.prerequisites === null;
    return (
      <Item key={code} code={code} name={name} meta={`${code} · ${period}º período sugerido`}>
        <Warnings texts={[...missingText(catalog, missing), ...(unpublished ? [UNPUBLISHED] : [])]} />
        {addButton("required", index, code, name)}
      </Item>
    );
  };

  const electiveItem = (suggestion: Suggestion, index: number | null) => {
    const { code, hours, reasons, warnings, missing, topics } = suggestion;
    const name = nameOf(catalog, code);
    return (
      <Item key={code} code={code} name={name} meta={`${code} · ${hours === null ? "carga não publicada" : `${hours} h`}`}>
        <Warnings texts={missingText(catalog, missing)} />
        <ul className="suggestions-reasons">
          {reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
        {topics.length > 0 && <Themes titles={topics} />}
        <Warnings texts={warnings} />
        {index !== null && addButton("available", index, code, name)}
      </Item>
    );
  };

  return (
    <section ref={root} className="suggestions" aria-labelledby="suggestions-title">
      <h2 id="suggestions-title">Sugestões</h2>
      <div className="field suggestions-semester">
        <label htmlFor="suggestions-semester">Para qual semestre?</label>
        <select
          id="suggestions-semester"
          value={semester}
          onChange={(event) => {
            chose.current = true;
            setSelected(Number(event.target.value));
          }}
        >
          {plan.semesters.map((_, index) => (
            <option key={index} value={index}>
              {periodName(plan, index)}
            </option>
          ))}
        </select>
      </div>

      <Group id="required" title="Obrigatórias">
        {result.required.length === 0 ? (
          <p className="suggestions-empty">Nenhuma obrigatória por colocar neste semestre.</p>
        ) : (
          <Paged key={semester} items={result.required} render={requiredItem} />
        )}
      </Group>

      {chosen.length === 0 ? (
        <p className="suggestions-invite">Escolha uma área para ver sugestões de optativas.</p>
      ) : (
        <>
          {needsReview([...result.available, ...result.blocked]) && (
            <Notice>
              Sugestões em revisão: a classificação por área ainda não foi conferida por alguém do curso.
            </Notice>
          )}
          <Group
            id="available"
            title="Optativas"
            // Hidden by the style sheet when the plan already shows another scene.
            aside={result.available.length > 0 && <div className="suggestions-scene" aria-hidden="true" />}
          >
            {result.available.length === 0 ? (
              <p className="suggestions-empty">Nenhuma optativa com afinidade para este semestre.</p>
            ) : (
              <Paged key={semester} items={result.available} render={electiveItem} />
            )}
          </Group>
          {result.blocked.length > 0 && (
            <details className="suggestions-blocked">
              <summary>
                <Chevron />
                Ainda trancadas ({result.blocked.length})
              </summary>
              <section aria-label="Ainda trancadas">
                <Paged key={semester} items={result.blocked} render={(suggestion) => electiveItem(suggestion, null)} />
              </section>
            </details>
          )}
        </>
      )}
      {/* For the copies of what was accepted, on their way out. React leaves the inside alone. */}
      <div ref={ghosts} className="suggestions-ghosts" aria-hidden="true" inert />
    </section>
  );
}

type Place = { x: number; y: number };
type Accepted = { places: Map<Element, Place>; ghost: HTMLElement };

/** Where each block is on the screen now, counted from the section, which the semesters above may push. */
function placesIn(root: Element) {
  const origin = root.getBoundingClientRect();
  return new Map(
    [...root.querySelectorAll(MOVABLE)].map((element) => {
      const { left, top } = element.getBoundingClientRect();
      return [element, { x: left - origin.left, y: top - origin.top }];
    }),
  );
}

/** A copy of the item where it was, with a check in place of the button. */
function ghostOf(root: Element, item: Element) {
  const origin = root.getBoundingClientRect();
  const { left, top, width, height } = item.getBoundingClientRect();
  const ghost = document.createElement("div");
  ghost.className = "suggestions-ghost";
  ghost.append(...item.cloneNode(true).childNodes);
  const button = ghost.querySelector("button[data-add]");
  button?.removeAttribute("data-add");
  button?.setAttribute("data-done", "");
  Object.assign(ghost.style, {
    left: `${left - origin.left}px`,
    top: `${top - origin.top}px`,
    width: `${width}px`,
    height: `${height}px`,
  });
  return ghost;
}

/** Each block goes from where it was to where it is now. What was not there, or changed row, fades in. */
function slide(root: Element, before: Map<Element, Place>) {
  const base = duration("--base");
  const timing: KeyframeAnimationOptions = { duration: base, delay: LIMIT - base, fill: "backwards" };
  return [...placesIn(root)].flatMap(([element, place]) => {
    const from = before.get(element);
    // Going right means going to the row above: a slide would cross over the others.
    if (!from || from.x < place.x) return animate(element, [{ opacity: 0 }, { opacity: 1 }], "--ease-out", timing) ?? [];
    const x = from.x - place.x;
    const y = from.y - place.y;
    if (x === 0 && y === 0) return [];
    const keyframes = [{ translate: `${x}px ${y}px` }, { translate: "0px 0px" }];
    return animate(element, keyframes, "--ease-in-out", timing) ?? [];
  });
}

function fadeOut(layer: Element, ghost: HTMLElement) {
  layer.append(ghost);
  // It holds for a moment, so the check is seen.
  const animation = animate(ghost, [{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], "--ease-out", {
    duration: duration("--base"),
    fill: "forwards",
  });
  if (animation) animation.onfinish = animation.oncancel = () => ghost.remove();
  else ghost.remove();
}

/** The first items of another semester, one after the other. */
function enterInTurn(root: Element) {
  const from = reducedMotion() ? { opacity: 0 } : { opacity: 0, translate: "0 8px" };
  const to = reducedMotion() ? { opacity: 1 } : { opacity: 1, translate: "0 0" };
  return [...root.querySelectorAll(LISTED)].slice(0, ENTERING).flatMap(
    (item, index) =>
      animate(item, [from, to], "--ease-out", {
        duration: duration("--base"),
        delay: index * STAGGER,
        fill: "backwards",
      }) ?? [],
  );
}

function missingText(catalog: Catalog, missing: string[]) {
  return missing.length === 0 ? [] : [`Falta cursar ${names.format(missing.map((code) => nameOf(catalog, code)))} antes.`];
}

function Group({ id, title, aside, children }: { id: string; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="suggestions-group" data-list={id} aria-labelledby={`suggestions-${id}`}>
      <div className="suggestions-group-top">
        <h3 id={`suggestions-${id}`} tabIndex={-1}>
          {title}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Paged<T>({ items, render }: { items: T[]; render(item: T, index: number): ReactNode }) {
  const list = useRef<HTMLUListElement>(null);
  const [shown, setShown] = useState(PAGE);
  const left = items.length - shown;

  function more() {
    flushSync(() => setShown(shown + PAGE));
    // The button may be gone, so the keyboard goes to the first new item.
    (list.current?.children[shown] as HTMLElement | undefined)?.focus();
  }

  return (
    <>
      <ul ref={list} className="suggestions-list">
        {items.slice(0, shown).map(render)}
      </ul>
      {left > 0 && (
        <button type="button" className="quiet" onClick={more}>
          Ver mais ({left === 1 ? "falta 1" : `faltam ${left}`})
        </button>
      )}
    </>
  );
}

function Item({ code, name, meta, children }: { code: string; name: string; meta: string; children: ReactNode }) {
  return (
    <li data-code={code} tabIndex={-1}>
      <h4>{name}</h4>
      <span className="suggestions-meta">{meta}</span>
      {children}
    </li>
  );
}

function Themes({ titles }: { titles: string[] }) {
  const all = themes(titles);
  return (
    <div className="suggestions-topics">
      <p>
        {count(all.length, "tema de semestre anterior combina", "temas de semestres anteriores combinam")}. O tema muda a
        cada semestre.
        {all.length > THEMES && ` Estes são ${THEMES} deles:`}
      </p>
      <ul>
        {all.slice(0, THEMES).map((title) => (
          <li key={title}>{title}</li>
        ))}
      </ul>
    </div>
  );
}

function Warnings({ texts }: { texts: string[] }) {
  return texts.map((text) => <Warning key={text}>{text}</Warning>);
}
