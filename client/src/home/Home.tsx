import { useState } from "react";
import sceneDark from "../../../brand/mascote/no-boas-vindas-dark.svg";
import sceneLight from "../../../brand/mascote/no-boas-vindas-light.svg";
import type { Plan } from "../../../shared/types.ts";
import { catalog } from "../data.ts";
import { CORE, startedInCore } from "../plan/core.ts";
import type { Theme } from "../theme.ts";
import { currentPathway, facadeLayout, readableName } from "./facade.ts";
import { Facade } from "./Facade.tsx";

type Props = { theme: Theme; plan: Plan | null };

export function Home({ theme, plan }: Props) {
  // The intended course is a choice inside the plan, not the course of the person.
  const [shown, setShown] = useState(() => (plan && startedInCore(plan) ? CORE : (plan?.course ?? "")));
  const { course, version, pathway } = currentPathway(catalog, shown);

  return (
    <>
      <section className="container opening">
        <div className="opening-text">
          <h1>O curso inteiro num só plano.</h1>
          <p>
            Veja as matérias do seu curso na UFMG, simule os próximos semestres e receba sugestões para a área que
            você quer seguir.
          </p>
          <a className="primary" href="#/plano">
            {plan ? "Abrir meu plano" : "Montar meu plano"}
          </a>
        </div>
        <img className="opening-scene" src={theme === "dark" ? sceneDark : sceneLight} alt="" width="820" height="820" />
      </section>

      <section className="container facade-section">
        <div className="facade-intro">
          <div>
            <h2>Cada janela é uma matéria</h2>
            <p>Escolha uma e veja o que vem antes dela e o que ela abre depois.</p>
          </div>
          <div className="field facade-course">
            <label htmlFor="course">Curso</label>
            <select id="course" value={course.id} onChange={(event) => setShown(event.target.value)}>
              {catalog.courses.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <Facade catalog={catalog} course={course.id} pathway={pathway} />
        <p className="facade-source">
          Obrigatórias de {course.name}, currículo {version.id}, {readableName(pathway.name)}. Aqui aparecem os
          semestres do 1º ao {facadeLayout(catalog, pathway).semesters.at(-1)}º.
        </p>
      </section>
    </>
  );
}
