import type { JSX, ReactNode } from "react";
import type { Catalog, Finding, Group, Pathway, Plan } from "../../../shared/types.ts";
import { nameOf } from "../home/facade.ts";
import { outsideText } from "../plan/issues.ts";
import { count } from "../plan/labels.ts";
import { periodLabel } from "./columns.ts";
import { Sheet } from "./Sheet.tsx";
import "./verifyPlan.css";

const names = new Intl.ListFormat("pt-BR");

const SOURCES = [
  {
    label: "Manual do Plano de Estudos (SIGA)",
    href: "https://www.ufmg.br/prograd/arquivos/docs/PlanodeEstudoGrad.pdf",
  },
  {
    label: "Resolução CEPE 01/2018",
    href: "https://www.ufmg.br/prograd/wp-content/uploads/2024/07/ResCepe012018.pdf",
  },
  {
    label: "Normas Gerais de Graduação",
    href: "https://www.ufmg.br/prograd/wp-content/uploads/2024/07/ResCepeComp0118.pdf",
  },
] as const;

export type VerifyPlanProps = {
  catalog: Catalog;
  pathway: Pathway;
  plan: Plan;
  findings: Finding[];
  onShowColumn(column: number): void;
  onClose(): void;
  notice?: ReactNode;
};

type DisplayItem = {
  key: string;
  level: "problem" | "check";
  column: number | null;
  text: string;
  details?: string[];
};

export function VerifyPlan({
  catalog,
  pathway,
  plan,
  findings,
  onShowColumn,
  onClose,
  notice,
}: VerifyPlanProps): JSX.Element {
  const items = buildDisplayItems(catalog, pathway, plan, findings);
  const problems = items.filter(({ level }) => level === "problem").length;
  const checks = items.filter(({ level }) => level === "check").length;
  const groups = groupItems(items);

  return (
    <Sheet title="Verificar plano" subtitle={summaryText(problems, checks)} onClose={onClose} notice={notice}>
      {items.length === 0 ? (
        <div className="verify-clean">
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="9" />
            <path d="M8 12.5l2.8 2.8L16.5 9.5" />
          </svg>
          <div>
            <p className="verify-clean-title">Nenhuma inconsistência encontrada no período atual e nos próximos.</p>
            <p className="verify-clean-note">O histórico de períodos já cursados não entra nesta conferência.</p>
          </div>
        </div>
      ) : (
        <div className="verify-groups">
          {groups.map(({ column, entries }) => {
            const label = column === null ? "Plano inteiro" : periodLabel(column);
            return (
              <section key={column === null ? "plan" : column} className="verify-group" aria-label={label}>
                <div className="verify-group-head">
                  <h3>{label}</h3>
                  {column !== null && (
                    <button
                      type="button"
                      className="secondary verify-go"
                      aria-label={`Ver ${label} no quadro`}
                      onClick={() => onShowColumn(column)}
                    >
                      Ver no quadro
                    </button>
                  )}
                </div>
                <ul className="verify-list">
                  {entries.map((item) => (
                    <li key={item.key} className={`verify-item verify-${item.level}`}>
                      <span className="verify-badge">
                        {item.level === "problem" ? (
                          <svg aria-hidden="true" viewBox="0 0 24 24">
                            <circle cx="12" cy="12" r="9" />
                            <path d="M12 8v5M12 16v.5" />
                          </svg>
                        ) : (
                          <svg aria-hidden="true" viewBox="0 0 24 24">
                            <path d="M12 4L3 20h18L12 4z" />
                            <path d="M12 10v4M12 17v.5" />
                          </svg>
                        )}
                        {item.level === "problem" ? "Para resolver" : "Para conferir"}
                      </span>
                      {item.details && item.details.length > 0 && (
                        <ul className="verify-sublist">
                          {item.details.map((line) => (
                            <li key={line}>{line}</li>
                          ))}
                        </ul>
                      )}
                      {item.text && <p className="verify-text">{item.text}</p>}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      <footer className="verify-footer">
        <h3>Regras usadas</h3>
        <p>
          Conferência baseada nas regras do SIGA e da UFMG para o período atual e os próximos: carga mínima e máxima por
          período, tempo máximo do curso, pré-requisitos, faixa de três períodos seguidos, obrigatórias atrasadas ou
          fora do plano e grupos curriculares.
        </p>
        <ul className="verify-sources">
          {SOURCES.map(({ label, href }) => (
            <li key={href}>
              <a href={href} target="_blank" rel="noopener">
                {label}
              </a>
            </li>
          ))}
        </ul>
        <p className="verify-disclaimer">Quem avalia o plano é o colegiado. Confira no SIGA.</p>
      </footer>
    </Sheet>
  );
}

function summaryText(problems: number, checks: number) {
  if (problems === 0 && checks === 0) return "Nenhuma inconsistência encontrada.";
  if (problems > 0 && checks > 0) {
    return `${count(problems, "ponto para resolver", "pontos para resolver")} e ${checks} para conferir.`;
  }
  if (problems > 0) return `${count(problems, "ponto para resolver", "pontos para resolver")}.`;
  return `${count(checks, "ponto para conferir", "pontos para conferir")}.`;
}

function isRedundantContainer(group: Group, allGroups: Group[]) {
  if (group.kind !== "container") return false;
  const target = group.minHours;
  if (target <= 0) return true;
  const others = allGroups.filter((other) => other.id !== group.id && other.minHours > 0).map((other) => other.minHours);
  const reachable = new Set<number>([0]);
  for (const value of others) {
    for (const sum of [...reachable]) {
      if (sum + value === target) return true;
      if (sum + value < target) reachable.add(sum + value);
    }
  }
  return false;
}

function buildDisplayItems(catalog: Catalog, pathway: Pathway, plan: Plan, findings: Finding[]): DisplayItem[] {
  const items: DisplayItem[] = [];
  const groupFindings: Finding[] = [];

  findings.forEach((finding, index) => {
    if (finding.rule === "group_hours") {
      groupFindings.push(finding);
      return;
    }
    items.push({
      key: `${finding.rule}-${finding.column ?? "plan"}-${finding.codes.join(",")}-${index}`,
      level: finding.level,
      column: finding.column,
      text: describeFinding(catalog, pathway, plan, finding),
    });
  });

  const groupItem = consolidateGroupHours(pathway, groupFindings);
  if (groupItem) items.push(groupItem);
  return items;
}

function consolidateGroupHours(pathway: Pathway, findings: Finding[]): DisplayItem | null {
  if (findings.length === 0) return null;
  const byId = new Map(pathway.groups.map((group) => [group.id, group]));
  const listLines: string[] = [];
  const unconfirmed: string[] = [];

  for (const finding of findings) {
    const group = finding.group !== undefined ? byId.get(finding.group) : undefined;
    if (group && isRedundantContainer(group, pathway.groups)) continue;
    const label = group?.name ?? finding.group ?? "Grupo curricular";
    if (group?.kind === "list") {
      if (finding.hours != null && finding.limit != null) {
        listLines.push(`${label}: ${finding.hours} h de ${finding.limit} h planejadas.`);
      } else {
        listLines.push(`${label}: carga abaixo do mínimo.`);
      }
    } else {
      unconfirmed.push(finding.limit != null ? `${label} (${finding.limit} h)` : label);
    }
  }

  if (listLines.length === 0 && unconfirmed.length === 0) return null;
  const unconfirmedText =
    unconfirmed.length > 0 ? `Não dá para confirmar pelo quadro: ${names.format(unconfirmed)}. Confira no SIGA.` : "Confira a carga dos grupos no SIGA.";

  return {
    key: "group_hours-consolidated",
    level: "check",
    column: null,
    details: listLines,
    text: unconfirmedText,
  };
}

function groupItems(items: DisplayItem[]) {
  const byColumn = new Map<number | null, DisplayItem[]>();
  for (const item of items) {
    const list = byColumn.get(item.column) ?? [];
    list.push(item);
    byColumn.set(item.column, list);
  }
  return [...byColumn.entries()]
    .sort(([a], [b]) => {
      if (a === null) return -1;
      if (b === null) return 1;
      return a - b;
    })
    .map(([column, entries]) => ({
      column,
      entries: [...entries].sort((a, b) => Number(a.level !== "problem") - Number(b.level !== "problem")),
    }));
}

function describeFinding(catalog: Catalog, pathway: Pathway, plan: Plan, finding: Finding) {
  const list = (codes: string[]) => names.format(codes.map((code) => nameOf(catalog, code)));

  switch (finding.rule) {
    case "max_hours":
      if (finding.level === "problem" && finding.hours != null && finding.limit != null) {
        return `${finding.hours} h, e o máximo do curso é ${finding.limit} h. Mova uma matéria para outro período.`;
      }
      if (finding.codes.length > 0) {
        const limitPart = finding.limit != null ? `o máximo de ${finding.limit} h` : "o máximo por período";
        return `Não sei a carga de ${list(finding.codes)}, então não dá para confirmar ${limitPart}. Confira no SIGA.`;
      }
      return "O máximo de horas por período deste curso não está publicado na base. Confira no SIGA.";

    case "min_hours":
      if (finding.limit == null) {
        return "O mínimo de horas por período deste curso não está publicado na base. Confira no SIGA.";
      }
      if (finding.hours != null) {
        return `${finding.hours} h, abaixo do mínimo de ${finding.limit} h. Confira se outras matérias fora do quadro completam a carga.`;
      }
      return `A carga está abaixo do mínimo de ${finding.limit} h. Confira se outras matérias completam o período.`;

    case "max_semesters":
      if (finding.level === "problem" && finding.limit != null) {
        return `Passa do tempo máximo de ${finding.limit} períodos do curso. Junte matérias em menos períodos ou procure o colegiado.`;
      }
      return "O tempo máximo deste curso não está publicado na base. Confira no SIGA.";

    case "prerequisite": {
      const subjectText = finding.codes.length > 0 ? list(finding.codes) : "Esta matéria";
      if (finding.level === "check") {
        if (finding.codes.length > 0 && finding.codes.every((code) => !Object.hasOwn(pathway.subjects, code))) {
          return `${subjectText}: ${outsideText(catalog, plan)} Confira no SIGA se ela conta para o curso.`;
        }
        return `${subjectText} tem pré-requisito não publicado na base. Confira no SIGA se já pode cursar.`;
      }
      const missing = finding.missing ?? [];
      if (missing.length > 0) {
        const missingText = list(missing);
        return `${subjectText} pede ${missingText} antes. Coloque em um período anterior ou mova ${subjectText} para depois.`;
      }
      return `${subjectText} tem pré-requisito faltando. Coloque o pré-requisito antes ou mova a matéria para depois.`;
    }

    case "three_periods": {
      const detail = finding.codes.length > 0 ? ` (${list(finding.codes)})` : "";
      return `Obrigatórias espalhadas por mais de três períodos seguidos da grade${detail}. Aproxime essas matérias em períodos mais próximos.`;
    }

    case "pending_required": {
      const pending = finding.missing?.length ? finding.missing : finding.codes;
      const detail = pending.length > 0 ? `: ${list(pending)}` : "";
      return `Há obrigatória atrasada que já poderia ser cursada${detail}. Confira na oferta se dá para pedir junto neste período.`;
    }

    case "missing_required": {
      const qty = count(finding.codes.length, "obrigatória", "obrigatórias");
      const detail = finding.codes.length > 0 ? `: ${list(finding.codes)}` : "";
      return `Falta incluir ${qty} no plano${detail}. Adicione no quadro antes de fechar o plano.`;
    }

    case "group_hours":
      return "Confira a carga dos grupos curriculares no SIGA.";

    case "unknown_subject": {
      const subjectText = finding.codes.length > 0 ? list(finding.codes) : "Esta matéria";
      return `${subjectText} não está no catálogo atual. Confira no SIGA se ela conta para o curso.`;
    }
  }
}
