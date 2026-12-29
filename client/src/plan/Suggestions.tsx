import { useLayoutEffect, useMemo, useRef, useState, type JSX, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { studentAt } from "../../../shared/plan.ts";
import { recommend } from "../../../shared/recommend.ts";
import type { Catalog, Plan, Profile, Result, Suggestion } from "../../../shared/types.ts";
import { nameOf, readableName } from "../home/facade.ts";
import { Notice } from "./Notice.tsx";
import { areas, needsReview, themes } from "./suggestionsData.ts";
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

export function Suggestions({ catalog, profiles, plan, onAdd }: Props): JSX.Element | null {
  const root = useRef<HTMLElement>(null);
  const focusAfterAdd = useRef<{ list: string; index: number } | null>(null);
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
  }, [plan]);

  if (!pathway || !result) return null;

  const periodName = `${plan.currentPeriod + semester}º período`;

  function addButton(list: string, index: number, code: string, name: string) {
    return (
      <button
        type="button"
        className="secondary"
        data-add
        aria-label={`Adicionar ${name} ao ${periodName}`}
        onClick={() => {
          // Set before: the plan may change before onAdd returns.
          focusAfterAdd.current = { list, index };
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
    const name = readableName(suggestion.name);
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
        <select id="suggestions-semester" value={semester} onChange={(event) => setSelected(Number(event.target.value))}>
          {plan.semesters.map((_, index) => (
            <option key={index} value={index}>
              {plan.currentPeriod + index}º período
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
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <path d="M9 5l7 7-7 7" />
                </svg>
                Ainda trancadas ({result.blocked.length})
              </summary>
              <section aria-label="Ainda trancadas">
                <Paged key={semester} items={result.blocked} render={(suggestion) => electiveItem(suggestion, null)} />
              </section>
            </details>
          )}
        </>
      )}
    </section>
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
        <button type="button" className="secondary" onClick={more}>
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
        {all.length === 1
          ? "1 tema de semestre anterior combina. O tema muda a cada semestre."
          : `${all.length} temas de semestres anteriores combinam. O tema muda a cada semestre.`}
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
  return texts.map((text) => (
    <p key={text} className="suggestions-warning">
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v6M12 16.5v.5" />
      </svg>
      <span>{text}</span>
    </p>
  ));
}
