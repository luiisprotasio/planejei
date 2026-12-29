import { useDeferredValue, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import sceneDark from "../../../brand/mascote/no-espera-dark.svg";
import sceneLight from "../../../brand/mascote/no-espera-light.svg";
import type { Catalog } from "../../../shared/types.ts";
import { catalog } from "../data.ts";
import { readableName } from "../home/facade.ts";
import { animate, duration } from "./motion.ts";
import { filterRows, normalize, pathwayRows, unlockedBy, type Kind } from "./search.ts";
import { SubjectItem } from "./SubjectItem.tsx";
import "./subjects.css";

const KINDS: [Kind, string][] = [
  ["all", "Todas"],
  ["required", "Obrigatórias"],
  ["other", "Optativas e outras"],
];
const NONE: string[] = [];
const PLURAL: Record<Kind, string> = { all: "matérias", required: "obrigatórias", other: "optativas" };
// About what fits in the field on a narrow screen.
const LONG_NAME = 24;

export function Subjects() {
  return <SubjectBrowser catalog={catalog} />;
}

type Choice = { course?: string; version?: string; pathway?: string };

export function SubjectBrowser({ catalog }: { catalog: Catalog }) {
  const [choice, setChoice] = useState<Choice>({});
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<Kind>("all");
  // The field answers first; the list follows.
  const deferredQuery = useDeferredValue(query);

  const course = catalog.courses.find(({ id }) => id === choice.course) ?? catalog.courses[0]!;
  const version =
    course.versions.find(({ id }) => id === choice.version) ??
    course.versions.find(({ current }) => current) ??
    course.versions[0]!;
  const pathway = version.pathways.find(({ id }) => id === choice.pathway) ?? version.pathways[0]!;

  const pathwayName = readableName(pathway.name);
  const rows = useMemo(() => pathwayRows(catalog, pathway), [catalog, pathway]);
  const unlocks = useMemo(() => unlockedBy(rows), [rows]);
  const incomplete = rows.some(({ entry }) => entry.prerequisites === null);
  const visible = useMemo(() => filterRows(rows, deferredQuery, kind), [rows, deferredQuery, kind]);

  // With nothing typed, an empty list means that the pathway has nothing of the filter.
  const subjectOfNone = pathwayName === "Tronco comum" ? "O tronco comum" : `O percurso ${pathwayName}`;
  const noneFound =
    normalize(deferredQuery) === "" ? `${subjectOfNone} não tem ${PLURAL[kind]}.` : "Nenhuma matéria encontrada.";

  // Another pathway or filter fades the new list in. Typing is not here: the search answers at once.
  const list = useRef<HTMLUListElement>(null);
  const choices = `${course.id}/${version.id}/${pathway.id}/${kind}`;
  const shown = useRef(choices);
  useLayoutEffect(() => {
    if (shown.current === choices) return;
    shown.current = choices;
    // Opacity only, so it is fine with reduced motion too.
    if (list.current) animate(list.current, [{ opacity: 0 }, { opacity: 1 }], "--ease-out", { duration: duration("--fast") });
  }, [choices]);

  return (
    <section className="container subjects">
      <h1 className="subjects-title">Matérias</h1>

      <div className="subjects-controls">
        <div className="subjects-field">
          <label htmlFor="subjects-course">Curso</label>
          <select id="subjects-course" value={course.id} onChange={(event) => setChoice({ course: event.target.value })}>
            {catalog.courses.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <div className="subjects-field">
          <label htmlFor="subjects-version">Currículo</label>
          <select
            id="subjects-version"
            value={version.id}
            onChange={(event) => setChoice({ course: course.id, version: event.target.value })}
          >
            {course.versions.map(({ id, current }) => (
              <option key={id} value={id}>
                {current ? `${id} (atual)` : id}
              </option>
            ))}
          </select>
        </div>
        <div className="subjects-field">
          <label htmlFor="subjects-pathway">Percurso</label>
          <select
            id="subjects-pathway"
            value={pathway.id}
            onChange={(event) => setChoice({ course: course.id, version: version.id, pathway: event.target.value })}
          >
            {version.pathways.map(({ id, name }) => (
              <option key={id} value={id}>
                {readableName(name)}
              </option>
            ))}
          </select>
          {/* The closed field cuts long names, and some differ only at the end. */}
          {pathwayName.length > LONG_NAME && (
            <p className="subjects-full-name" aria-hidden="true">
              {pathwayName}
            </p>
          )}
        </div>
      </div>

      <div className="subjects-field">
        <label htmlFor="subjects-search">Buscar por nome ou código</label>
        <input
          id="subjects-search"
          type="search"
          value={query}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      <fieldset className="subjects-filter">
        <legend>Mostrar</legend>
        {KINDS.map(([value, label]) => (
          <label key={value}>
            <input type="radio" name="subjects-kind" checked={kind === value} onChange={() => setKind(value)} />
            {label}
          </label>
        ))}
      </fieldset>

      <p className="subjects-count" role="status">
        {visible.length === 0
          ? noneFound
          : `${visible.length} ${visible.length === 1 ? "matéria" : "matérias"}`}
      </p>

      {visible.length === 0 ? (
        <NothingFound filtered={kind !== "all"} />
      ) : (
        // A new key closes every subject when the pathway changes.
        <ul ref={list} className="subjects-list" key={`${course.id}/${version.id}/${pathway.id}`}>
          {visible.map((row) => (
            <SubjectItem
              key={row.code}
              catalog={catalog}
              row={row}
              group={pathway.groups.find(({ id }) => id === row.entry.group)?.name ?? row.entry.group}
              unlocks={unlocks.get(row.code) ?? NONE}
              incomplete={incomplete}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

// The header sets the theme on <html>, and an <img> cannot read the page colors.
function subscribeTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

function NothingFound({ filtered }: { filtered: boolean }) {
  const theme = useSyncExternalStore(subscribeTheme, () => document.documentElement.dataset.theme);

  return (
    <div className="subjects-empty">
      <img src={theme === "dark" ? sceneDark : sceneLight} alt="" width="200" height="200" />
      <p>{filtered ? "Tente o filtro Todas." : "Tente parte do nome ou o código."}</p>
    </div>
  );
}
