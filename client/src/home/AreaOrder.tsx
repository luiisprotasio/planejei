import { Fragment } from "react";
import type { Area, Profile } from "../../../shared/types.ts";

const LABELS: Record<Area, string> = {
  software: "software",
  data_ai: "dados e IA",
  systems_networks: "sistemas e redes",
  security: "segurança",
  theory: "teoria",
  algebra_analysis: "álgebra e análise",
  statistics: "estatística",
  optimization: "otimização",
  hardware: "hardware",
  graphics_games: "gráficos e jogos",
  hci: "interação humano-computador",
  management: "gestão",
  information_science: "ciência da informação",
  physics: "física",
};

const TIERS = [
  { weight: 3, title: "Primeiro" },
  { weight: 2, title: "Depois" },
  { weight: 1, title: "Também ajuda" },
];

export function AreaOrder({ chosen }: { chosen: Profile[] }) {
  if (chosen.length === 0) return <p data-slide="empty">Marque uma área para ver a ordem das sugestões.</p>;

  const areas = [...new Set(chosen.flatMap(({ weights }) => Object.keys(weights) as Area[]))];
  const weightOf = (area: Area) => Math.max(...chosen.map(({ weights }) => weights[area] ?? 0));
  const tiers = TIERS.map(({ weight, title }) => ({
    title,
    items: areas.filter((area) => weightOf(area) === weight),
  })).filter(({ items }) => items.length > 0);

  return (
    <>
      <p className="order-title" data-slide="title">As sugestões seguem esta ordem:</p>
      <dl>
        {tiers.map(({ title, items }) => (
          // Atomic: a screen reader says the whole group, not only the area that came in.
          <div key={title} aria-atomic="true">
            <dt data-slide={title}>{title}</dt>
            <dd>
              {items.map((area, index) => {
                const label = LABELS[area];
                return (
                  <Fragment key={area}>
                    {index > 0 && " "}
                    <span data-slide={area}>
                      {index === 0 ? label[0]!.toUpperCase() + label.slice(1) : label}
                      {index < items.length - 1 && ","}
                    </span>
                  </Fragment>
                );
              })}
            </dd>
          </div>
        ))}
      </dl>
      {chosen.length > 1 && <p data-slide="both">Em cada grupo, vêm antes as matérias que servem para as duas áreas.</p>}
      <p className="muted" data-slide="reason">Cada sugestão vem com o motivo. Você decide o que entra no plano.</p>
    </>
  );
}
