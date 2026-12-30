import sceneDark from "../../../brand/mascote/no-boas-vindas-dark.svg";
import sceneLight from "../../../brand/mascote/no-boas-vindas-light.svg";
import type { Plan } from "../../../shared/types.ts";
import type { Theme } from "../theme.ts";

type Props = { theme: Theme; plan: Plan | null };

export function Home({ theme, plan }: Props) {
  return (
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
  );
}
