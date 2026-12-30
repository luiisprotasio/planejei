import type { Catalog } from "../../../shared/types.ts";
import { readableName } from "../home/facade.ts";
import { CORE } from "../plan/core.ts";
import { Chevron } from "../plan/Chevron.tsx";
import type { Chosen } from "./answers.ts";

function find(catalog: Catalog, chosen: Chosen) {
  const course = catalog.courses.find(({ id }) => id === chosen.course)!;
  const version = course.versions.find(({ id }) => id === chosen.version)!;
  const pathway = version.pathways.find(({ id }) => id === chosen.pathway)!;
  return { course, version, pathway };
}

/** For after "a grade". */
export function gridName(catalog: Catalog, chosen: Chosen) {
  const { course, version } = find(catalog, chosen);
  return `${course.id === CORE ? "do tronco comum de" : "de"} ${course.name}, currículo ${version.id}`;
}

type Props = { catalog: Catalog; chosen: Chosen; onChange(chosen: Chosen): void };

/** Closed, because the text above already names the curriculum. Shows nothing when there is nothing to change. */
export function Curriculum({ catalog, chosen, onChange }: Props) {
  const { course, version, pathway } = find(catalog, chosen);
  // Who entered through the core only has the curricula that the core has.
  const core = catalog.courses.find(({ id }) => id === CORE);
  const versions =
    chosen.entry === CORE
      ? course.versions.filter(({ id }) => id === version.id || core?.versions.some((each) => each.id === id))
      : course.versions;
  const pathways = version.pathways;
  if (versions.length === 1 && pathways.length === 1) return null;

  return (
    <details className="start-change">
      <summary>
        <Chevron />
        {versions.length === 1
          ? "Mudar percurso"
          : pathways.length === 1
            ? "Mudar currículo"
            : "Mudar currículo ou percurso"}
      </summary>
      <div className="start-curriculum">
        {versions.length > 1 && (
          <div className="field">
            <label htmlFor="start-version">Currículo</label>
            <select
              id="start-version"
              value={version.id}
              onChange={(event) => {
                const next = versions.find(({ id }) => id === event.target.value)!;
                onChange({ ...chosen, version: next.id, pathway: next.pathways[0]!.id });
              }}
            >
              {versions.map(({ id, current, startUnknown }) => (
                <option key={id} value={id}>
                  {`${id}${current ? " (atual)" : startUnknown ? " (novo)" : ""}`}
                </option>
              ))}
            </select>
          </div>
        )}
        {pathways.length > 1 && (
          <div className="field">
            <label htmlFor="start-pathway">Percurso</label>
            <select
              id="start-pathway"
              value={pathway.id}
              onChange={(event) => onChange({ ...chosen, pathway: event.target.value })}
            >
              {pathways.map(({ id, name }) => (
                <option key={id} value={id}>
                  {readableName(name)}
                </option>
              ))}
            </select>
            {/* A narrow select cuts long names. Screen readers already get the whole name from it. */}
            <span className="start-pathway-name" aria-hidden="true">
              {readableName(pathway.name)}
            </span>
          </div>
        )}
      </div>
    </details>
  );
}
