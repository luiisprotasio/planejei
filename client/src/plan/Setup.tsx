import { useRef, useState, type SubmitEvent } from "react";
import { createPlan } from "../../../shared/plan.ts";
import type { Catalog, Plan, Profile } from "../../../shared/types.ts";
import type { Draft } from "../data.ts";
import { AreaPicker } from "../home/AreaPicker.tsx";
import { currentPathway, readableName } from "../home/facade.ts";
import { UnknownLimit } from "./Notice.tsx";

type Props = { catalog: Catalog; profiles: Profile[]; draft: Draft; onCreate(plan: Plan): void };

function start(catalog: Catalog, courseId: string) {
  const { course, version, pathway } = currentPathway(catalog, courseId);
  return { course: course.id, version: version.id, pathway: pathway.id };
}

export function Setup({ catalog, profiles, draft, onCreate }: Props) {
  const [chosen, setChosen] = useState(() => start(catalog, draft.course));
  const [areas, setAreas] = useState(draft.profiles);
  const [period, setPeriod] = useState("");
  const [invalid, setInvalid] = useState(false);
  const periodInput = useRef<HTMLInputElement>(null);

  const course = catalog.courses.find(({ id }) => id === chosen.course)!;
  const version = course.versions.find(({ id }) => id === chosen.version)!;
  const pathway = version.pathways.find(({ id }) => id === chosen.pathway)!;
  const max = version.maxSemesters;

  function choose(next: typeof chosen) {
    setChosen(next);
    setInvalid(false);
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    let plan: Plan;
    try {
      plan = createPlan(catalog, { ...chosen, profiles: areas, currentPeriod: Number(period) });
    } catch (error) {
      // The other fields only offer valid options, so any other error is a bug.
      if (!(error instanceof Error && error.message.includes("currentPeriod"))) throw error;
      setInvalid(true);
      periodInput.current?.focus();
      return;
    }
    onCreate(plan);
  }

  return (
    <form className="setup-form" noValidate onSubmit={submit}>
      <div className="field">
        <label htmlFor="setup-course">Seu curso</label>
        <select
          id="setup-course"
          value={course.id}
          onChange={(event) => choose(start(catalog, event.target.value))}
        >
          {catalog.courses.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="setup-version">Currículo</label>
        <select
          id="setup-version"
          value={version.id}
          onChange={(event) => {
            const next = course.versions.find(({ id }) => id === event.target.value)!;
            choose({ course: course.id, version: next.id, pathway: next.pathways[0]!.id });
          }}
        >
          {course.versions.map(({ id, current }) => (
            <option key={id} value={id}>
              {current ? `${id} (atual)` : id}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="setup-pathway">Percurso</label>
        <select
          id="setup-pathway"
          value={pathway.id}
          onChange={(event) => choose({ ...chosen, pathway: event.target.value })}
        >
          {version.pathways.map(({ id, name }) => (
            <option key={id} value={id}>
              {readableName(name)}
            </option>
          ))}
        </select>
        {/* A narrow select cuts long names. Screen readers already get the whole name from it. */}
        <span className="setup-pathway-name" aria-hidden="true">
          {readableName(pathway.name)}
        </span>
      </div>

      <div className="field">
        <label htmlFor="setup-period">Em que período você está?</label>
        <input
          ref={periodInput}
          id="setup-period"
          type="number"
          inputMode="numeric"
          min={1}
          max={max ?? undefined}
          value={period}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? "setup-period-error setup-period-hint" : "setup-period-hint"}
          onChange={(event) => {
            setPeriod(event.target.value);
            setInvalid(false);
          }}
        />
        {invalid && (
          <p id="setup-period-error" className="field-error" role="alert">
            {max === null ? "Digite um número inteiro a partir de 1." : `Digite um número inteiro de 1 a ${max}.`}
          </p>
        )}
        <p id="setup-period-hint" className="field-hint">
          As obrigatórias dos períodos anteriores entram como cursadas.
        </p>
        {max === null && <UnknownLimit />}
      </div>

      <div>
        <h2 className="setup-areas-title">Que áreas você quer seguir?</h2>
        <AreaPicker profiles={profiles} value={areas} onChange={setAreas} />
      </div>

      <button type="submit" className="primary">
        Criar meu plano
      </button>
    </form>
  );
}
