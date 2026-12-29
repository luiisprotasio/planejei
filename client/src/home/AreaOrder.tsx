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
  if (chosen.length === 0) return <p>Marque uma área para ver a ordem das sugestões.</p>;

  const areas = [...new Set(chosen.flatMap(({ weights }) => Object.keys(weights) as Area[]))];
  const weightOf = (area: Area) => Math.max(...chosen.map(({ weights }) => weights[area] ?? 0));
  const tiers = TIERS.map(({ weight, title }) => ({
    title,
    text: areas
      .filter((area) => weightOf(area) === weight)
      .map((area) => LABELS[area])
      .join(", "),
  })).filter(({ text }) => text);

  return (
    <>
      <p className="order-title">As sugestões seguem esta ordem:</p>
      <dl>
        {tiers.map(({ title, text }) => (
          <div key={title}>
            <dt>{title}</dt>
            <dd>{text[0]!.toUpperCase() + text.slice(1)}</dd>
          </div>
        ))}
      </dl>
      {chosen.length > 1 && <p>Em cada grupo, vêm antes as matérias que servem para as duas áreas.</p>}
      <p className="muted">Cada sugestão vem com o motivo. Você decide o que entra no plano.</p>
    </>
  );
}
