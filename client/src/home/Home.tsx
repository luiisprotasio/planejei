import sceneDark from "../../../brand/mascote/no-boas-vindas-dark.svg";
import sceneLight from "../../../brand/mascote/no-boas-vindas-light.svg";
import { catalog, profiles, type Draft } from "../data.ts";
import type { Theme } from "../theme.ts";
import { AreaOrder } from "./AreaOrder.tsx";
import { AreaPicker } from "./AreaPicker.tsx";
import { currentPathway, facadeLayout, readableName } from "./facade.ts";
import { Facade } from "./Facade.tsx";
import { Slide } from "./Slide.tsx";

type Props = { theme: Theme; draft: Draft; onDraftChange(draft: Draft): void };

export function Home({ theme, draft, onDraftChange }: Props) {
  const { course, version, pathway } = currentPathway(catalog, draft.course);

  return (
    <>
      <section className="container opening">
        <div className="opening-text">
          <h1>O curso inteiro num só plano.</h1>
          <p>
            Veja as matérias do seu curso na UFMG, simule os próximos semestres e receba sugestões para a área que
            você quer seguir.
          </p>
          <div className="opening-form">
            <div className="field">
              <label htmlFor="course">Seu curso</label>
              <select
                id="course"
                value={course.id}
                onChange={(event) => onDraftChange({ ...draft, course: event.target.value })}
              >
                {catalog.courses.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <a className="primary" href="#/plano">
              Montar meu plano
            </a>
          </div>
        </div>
        <img className="opening-scene" src={theme === "dark" ? sceneDark : sceneLight} alt="" width="820" height="820" />
      </section>

      <section className="container facade-section">
        <div className="facade-intro">
          <h2>Cada janela é uma matéria</h2>
          <p>Escolha uma e veja o que vem antes dela e o que ela abre depois.</p>
        </div>
        <Facade catalog={catalog} course={course.id} pathway={pathway} />
        <p className="facade-source">
          Obrigatórias de {course.name}, currículo {version.id}, {readableName(pathway.name)}. Aqui aparecem os
          semestres do 1º ao {facadeLayout(catalog, pathway).semesters.at(-1)}º.
        </p>
      </section>

      <section className="areas">
        <div className="container">
          <div className="areas-picker">
            <h2>Que áreas combinam com você?</h2>
            <AreaPicker
              profiles={profiles}
              value={draft.profiles}
              onChange={(ids) => onDraftChange({ ...draft, profiles: ids })}
            />
          </div>
          <Slide className="areas-order" aria-live="polite">
            <AreaOrder chosen={profiles.filter(({ id }) => draft.profiles.includes(id))} />
          </Slide>
        </div>
      </section>
    </>
  );
}
