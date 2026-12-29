import { useRef, useState, type SubmitEvent } from "react";
import { changeIntendedCourse, createPlan } from "../../../shared/plan.ts";
import type { Catalog, Plan, Profile } from "../../../shared/types.ts";
import type { Draft } from "../data.ts";
import { AreaPicker } from "../home/AreaPicker.tsx";
import { currentPathway, readableName } from "../home/facade.ts";
import { CORE, type Intended } from "./core.ts";
import { IntendedCourse } from "./IntendedCourse.tsx";
import { UnknownLimit } from "./Notice.tsx";

type Props = { catalog: Catalog; profiles: Profile[]; draft: Draft; onCreate(plan: Plan): void };

type Chosen = Pick<Plan, "course" | "version" | "pathway" | "entry">;

function start(catalog: Catalog, courseId: string): Chosen {
  const { course, version, pathway } = currentPathway(catalog, courseId);
  return {
    course: course.id,
    version: version.id,
    pathway: pathway.id,
    ...(course.id === CORE ? { entry: CORE } : {}),
  };
}

/** The same curriculum and pathway that a plan of the core gets when it changes. */
function startIntended(catalog: Catalog, id: Intended): Chosen {
  const plan = createPlan(catalog, { ...start(catalog, CORE), profiles: [], currentPeriod: 1 });
  const { course, version, pathway, entry } = changeIntendedCourse(catalog, plan, id);
  return { course, version, pathway, entry };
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
  const inCore = chosen.entry === CORE;
  // The core belongs to one curriculum of each course.
  const versions = inCore ? [version] : course.versions;

  function choose(next: Chosen) {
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
          value={inCore ? CORE : course.id}
          onChange={(event) => choose(start(catalog, event.target.value))}
        >
          {catalog.courses.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>

      {inCore && (
        <IntendedCourse
          id="setup-intended"
          hint="Você pode trocar depois. Nada sai do plano."
          catalog={catalog}
          value={course.id}
          onChange={(id) => choose(startIntended(catalog, id))}
        />
      )}

      <div className="field">
        <label htmlFor="setup-version">Currículo</label>
        <select
          id="setup-version"
          value={version.id}
          onChange={(event) => {
            const next = course.versions.find(({ id }) => id === event.target.value)!;
            choose({ ...chosen, version: next.id, pathway: next.pathways[0]!.id });
          }}
        >
          {versions.map(({ id, current }) => (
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
