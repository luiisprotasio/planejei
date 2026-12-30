import type { JSX, ReactNode } from "react";
import type { Catalog } from "../../../shared/types.ts";
import { nameOf } from "../home/facade.ts";
import { count } from "../plan/labels.ts";
import { periodLabel } from "./columns.ts";
import type { Finding } from "./consistency.ts";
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
  findings: Finding[];
  onShowColumn(column: number): void;
  onClose(): void;
  notice?: ReactNode;
};

export function VerifyPlan({ catalog, findings, onShowColumn, onClose, notice }: VerifyPlanProps): JSX.Element {
  const problems = findings.filter(({ level }) => level === "problem").length;
  const checks = findings.filter(({ level }) => level === "check").length;
  const groups = groupFindings(findings);

  return (
    <Sheet title="Verificar plano" subtitle={summaryText(problems, checks)} onClose={onClose} notice={notice}>
      {findings.length === 0 ? (
        <div className="verify-clean">
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="9" />
            <path d="M8 12.5l2.8 2.8L16.5 9.5" />
          </svg>
          <div>
            <p className="verify-clean-title">Nenhuma inconsistência encontrada nos períodos atuais e futuros.</p>
            <p className="verify-clean-note">O histórico de períodos já cursados não entra nesta conferência.</p>
          </div>
        </div>
      ) : (
        <div className="verify-groups">
          {groups.map(({ column, items }) => {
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
                  {items.map((finding, index) => (
                    <li
                      key={`${finding.rule}-${finding.codes.join(",")}-${index}`}
                      className={`verify-item verify-${finding.level}`}
                    >
                      <span className="verify-badge">
                        {finding.level === "problem" ? (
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
                        {finding.level === "problem" ? "Para resolver" : "Para conferir"}
                      </span>
                      <p className="verify-text">{describeFinding(catalog, finding)}</p>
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
          Conferência baseada nas regras do SIGA e da UFMG para o período atual e os futuros: carga mínima e máxima por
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

function groupFindings(findings: Finding[]) {
  const byColumn = new Map<number | null, Finding[]>();
  for (const finding of findings) {
    const list = byColumn.get(finding.column) ?? [];
    list.push(finding);
    byColumn.set(finding.column, list);
  }
  return [...byColumn.entries()]
    .sort(([a], [b]) => {
      if (a === null) return -1;
      if (b === null) return 1;
      return a - b;
    })
    .map(([column, items]) => ({
      column,
      items: [...items].sort((a, b) => Number(a.level !== "problem") - Number(b.level !== "problem")),
    }));
}

function describeFinding(catalog: Catalog, finding: Finding) {
  const list = (codes: string[]) => names.format(codes.map((code) => nameOf(catalog, code)));
  const period = finding.column === null ? "" : `${periodLabel(finding.column)}: `;

  switch (finding.rule) {
    case "max_hours":
      if (finding.hours != null && finding.limit != null) {
        return `${period}${finding.hours} h, e o máximo do curso é ${finding.limit} h. Mova uma matéria para outro período.`;
      }
      return `${period}a carga passa do máximo do curso. Mova uma matéria para outro período.`;

    case "min_hours":
      if (finding.hours != null && finding.limit != null) {
        return `${period}${finding.hours} h, abaixo do mínimo de ${finding.limit} h. Confira se outras matérias fora do quadro completam a carga.`;
      }
      return `${period}a carga está abaixo do mínimo do curso. Confira se outras matérias completam o período.`;

    case "max_semesters":
      if (finding.limit != null) {
        return `O plano passa do tempo máximo de ${finding.limit} períodos do curso. Junte matérias em menos períodos ou procure o colegiado.`;
      }
      return "O plano passa do tempo máximo do curso. Junte matérias em menos períodos ou procure o colegiado.";

    case "prerequisite": {
      const subjectText = finding.codes.length > 0 ? list(finding.codes) : "Esta matéria";
      if (finding.level === "check") {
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
      return `${period}obrigatórias espalhadas por mais de três períodos seguidos da grade${detail}. Aproxime essas matérias em períodos mais próximos.`;
    }

    case "pending_required": {
      const pending = finding.missing?.length ? finding.missing : finding.codes;
      const detail = pending.length > 0 ? `: ${list(pending)}` : "";
      return `${period}há obrigatória atrasada que já poderia ser cursada${detail}. Confira na oferta se dá para pedir junto neste período.`;
    }

    case "missing_required": {
      const qty = count(finding.codes.length, "obrigatória", "obrigatórias");
      const detail = finding.codes.length > 0 ? `: ${list(finding.codes)}` : "";
      return `Falta incluir ${qty} no plano${detail}. Adicione no quadro antes de fechar o plano.`;
    }

    case "group_hours": {
      const groupName = finding.group ?? "curricular";
      const numbers =
        finding.hours != null && finding.limit != null ? ` (${finding.hours} h de ${finding.limit} h)` : "";
      return `A carga do grupo ${groupName}${numbers} não pode ser confirmada só pelo quadro. Confira no SIGA.`;
    }

    case "unknown_subject": {
      const subjectText = finding.codes.length > 0 ? list(finding.codes) : "Esta matéria";
      return `${subjectText} não está no catálogo atual ou neste currículo. Confira no SIGA se ela conta para o curso.`;
    }
  }
}
