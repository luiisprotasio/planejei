import { Fragment, useDeferredValue, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import sceneDark from "../../../brand/mascote/no-espera-dark.svg";
import sceneLight from "../../../brand/mascote/no-espera-light.svg";
import type { Catalog, Fit, Profile } from "../../../shared/types.ts";
import { catalog } from "../data.ts";
import { readableName } from "../home/facade.ts";
import { animate, duration } from "./motion.ts";
import { filterRows, normalize, pathwayRows, sectorsOf, type Kind } from "./search.ts";
import { sectorLabel } from "./sectors.ts";
import { SubjectCard } from "./SubjectCard.tsx";
import "./subjects.css";

const KINDS: [Kind, string][] = [
  ["all", "Todas"],
  ["required", "Obrigatórias"],
  ["other", "Optativas e outras"],
];
const PLURAL: Record<Kind, string> = { all: "matérias", required: "obrigatórias", other: "optativas" };
// About what fits in the field on a narrow screen.
const LONG_NAME = 24;

export function Subjects() {
  return <SubjectBrowser catalog={catalog} />;
}

type Choice = { course?: string; version?: string; pathway?: string };

export function SubjectBrowser({
  catalog,
  profilesList,
  fitData,
}: {
  catalog: Catalog;
  profilesList?: Profile[];
  fitData?: Fit;
}) {
  const [choice, setChoice] = useState<Choice>({});
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<Kind>("all");
  const [chosenSector, setSector] = useState("");
  const [openCode, setOpenCode] = useState<string | null>(null);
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
  const sectors = useMemo(() => sectorsOf(rows), [rows]);
  // A sector that the new pathway does not have goes back to all, and does not come back later.
  const sector = sectors.some(({ id }) => id === chosenSector) ? chosenSector : "";
  if (sector !== chosenSector) setSector(sector);
  const visible = useMemo(() => filterRows(rows, deferredQuery, kind, sector), [rows, deferredQuery, kind, sector]);
  const sectorText = sectors.filter(({ id }) => id === sector).map(({ id, count }) => sectorLabel(id, count))[0];
  const firstChoice =
    version === (course.versions.find(({ current }) => current) ?? course.versions[0]) &&
    pathway === version.pathways[0];
  const kindInUse = kind === "all" ? undefined : KINDS.find(([value]) => value === kind)![1];

  // With nothing typed, an empty list means that the pathway has nothing of the filter.
  const subjectOfNone = pathwayName === "Tronco comum" ? "O tronco comum" : `O percurso ${pathwayName}`;
  const noneFound =
    normalize(deferredQuery) !== ""
      ? "Nenhuma matéria encontrada."
      : sector === ""
        ? `${subjectOfNone} não tem ${PLURAL[kind]}.`
        : `O setor ${sector} não tem ${PLURAL[kind]} neste percurso.`;
  const filtersOn = [sector !== "" && "o setor Todos", kind !== "all" && "o filtro Todas em Mais opções"].filter(Boolean);
  const hint = filtersOn.length > 0 ? `Tente ${filtersOn.join(" ou ")}.` : "Tente parte do nome ou o código.";

  // Another pathway or filter fades the new list in. Typing is not here: the search answers at once.
  const list = useRef<HTMLUListElement>(null);
  const choices = `${course.id}/${version.id}/${pathway.id}/${kind}/${sector}`;
  const shown = useRef(choices);
  useLayoutEffect(() => {
    if (shown.current === choices) return;
    shown.current = choices;
    // Opacity only, so it is fine with reduced motion too.
    if (list.current) animate(list.current, [{ opacity: 0 }, { opacity: 1 }], "--ease-out", { duration: duration("--fast") });
  }, [choices]);

  return (
    <section className="container subjects">
      <h1 className="subjects-title">Consulta</h1>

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
          <label htmlFor="subjects-sector">Setor</label>
          <select id="subjects-sector" value={sector} onChange={(event) => setSector(event.target.value)}>
            <option value="">Todos</option>
            {sectors.map(({ id, count }) => (
              <option key={id} value={id}>
                {sectorLabel(id, count)}
              </option>
            ))}
          </select>
          {sectorText !== undefined && sectorText.length > LONG_NAME && (
            <p className="subjects-full-name subjects-full-sector" aria-hidden="true">
              {sectorText}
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

      {/* The same look and motion as a subject. */}
      <details className="subjects-item subjects-more">
        <summary>
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d="M9 5l7 7-7 7" />
          </svg>
          <span className="subjects-summary">
            <span className="subjects-more-title">Mais opções</span>
            {/* What is chosen inside is told here, so that a filtered list always shows why. */}
            {(!firstChoice || kindInUse !== undefined) && (
              <span className="subjects-meta">
                {!firstChoice && (
                  <>
                    Currículo {version.id} ·{" "}
                    {/* A long name may break after a slash, not in the middle of a word. */}
                    {pathwayName.split("/").map((part, index) => (
                      <Fragment key={index}>
                        {index > 0 && (
                          <>
                            /<wbr />
                          </>
                        )}
                        {part}
                      </Fragment>
                    ))}
                  </>
                )}
                {!firstChoice && kindInUse !== undefined && " · "}
                {kindInUse !== undefined && `Mostrar: ${kindInUse}`}
              </span>
            )}
          </span>
        </summary>
        <fieldset className="subjects-filter">
          <legend>Mostrar</legend>
          {KINDS.map(([value, label]) => (
            <label key={value}>
              <input type="radio" name="subjects-kind" checked={kind === value} onChange={() => setKind(value)} />
              {label}
            </label>
          ))}
        </fieldset>
        <div className="subjects-controls">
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
      </details>

      <p className="subjects-count" role="status">
        {visible.length === 0
          ? noneFound
          : `${visible.length} ${visible.length === 1 ? "matéria" : "matérias"}`}
      </p>

      {visible.length === 0 ? (
        <NothingFound hint={hint} />
      ) : (
        <ul ref={list} className="subjects-list" key={`${course.id}/${version.id}/${pathway.id}`}>
          {visible.map(({ code, name, entry }) => {
            const hours = catalog.subjects[code]?.hours;
            const group = pathway.groups.find(({ id }) => id === entry.group)?.name ?? entry.group;
            return (
              <li key={code}>
                <button type="button" className="subjects-row" onClick={() => setOpenCode(code)}>
                  <span className="subjects-summary">
                    <span className="subjects-name">{name}</span>
                    <span className="subjects-meta">
                      {code} · {hours == null ? "carga não publicada" : `${hours} h`} ·{" "}
                      {entry.period === null ? group : `${entry.period}º período`}
                    </span>
                  </span>
                  <svg aria-hidden="true" viewBox="0 0 24 24">
                    <path d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {openCode !== null && (
        <SubjectCard
          catalog={catalog}
          pathway={pathway}
          code={openCode}
          profilesList={profilesList}
          fitData={fitData}
          onClose={() => setOpenCode(null)}
        />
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

function NothingFound({ hint }: { hint: string }) {
  const theme = useSyncExternalStore(subscribeTheme, () => document.documentElement.dataset.theme);

  return (
    <div className="subjects-empty">
      <img src={theme === "dark" ? sceneDark : sceneLight} alt="" width="200" height="200" />
      <p>{hint}</p>
    </div>
  );
}
