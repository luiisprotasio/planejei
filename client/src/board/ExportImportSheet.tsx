import { useEffect, useRef, useState, type ChangeEvent, type JSX, type ReactNode } from "react";
import { withPast } from "../../../shared/plan.ts";
import type { Catalog, Plan } from "../../../shared/types.ts";
import { readableName } from "../home/facade.ts";
import { hasManual } from "../manual.ts";
import { MAX_CSV_BYTES, planFromCsv, planToCsv, type CsvError } from "../planCsv.ts";
import { count } from "../plan/labels.ts";
import { Warning } from "../plan/Warning.tsx";
import { preparePrint, printPlan } from "../print/printPlan.ts";
import { periodLabel } from "./columns.ts";
import { Sheet } from "./Sheet.tsx";
import "./exportImport.css";

export type ExportImportSheetProps = {
  catalog: Catalog;
  /** Present when opened from the board; omitted when importing before creating a plan. */
  plan?: Plan;
  onImport(plan: Plan): void;
  onClose(): void;
  notice?: ReactNode;
};

export function exportCsvFilename(plan: Plan, now = new Date()) {
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `planejei-${plan.course}-${year}-${month}-${day}.csv`;
}

export function ExportImportSheet({
  catalog,
  plan,
  onImport,
  onClose,
  notice,
}: ExportImportSheetProps): JSX.Element {
  const fileInput = useRef<HTMLInputElement>(null);
  const importBtn = useRef<HTMLButtonElement>(null);
  const readSeq = useRef(0);
  const [pending, setPending] = useState<Plan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);

  const hasPlan = plan !== undefined;

  useEffect(
    () => () => {
      readSeq.current++;
    },
    [],
  );

  useEffect(() => {
    if (!hasPlan) return;
    void preparePrint().catch(() => {});
  }, [hasPlan]);

  function downloadCsv() {
    if (!plan) return;
    setError(null);
    const csv = planToCsv(catalog, plan);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = exportCsvFilename(plan);
    document.body.appendChild(link);
    link.click();
    link.remove();
    // Safari may cancel the download if the object URL is revoked synchronously.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  async function savePdf() {
    if (!plan || printing) return;
    setError(null);
    if (typeof window.print !== "function") {
      setError(PRINT_ERROR);
      return;
    }
    setPrinting(true);
    try {
      await printPlan(catalog, plan);
    } catch {
      setError(PRINT_ERROR);
    } finally {
      setPrinting(false);
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    // Reset immediately so choosing the exact same file again still triggers onChange.
    input.value = "";
    if (!file) return;

    const seq = ++readSeq.current;
    setError(null);
    setPending(null);

    if (file.size > MAX_CSV_BYTES) {
      setError(csvErrorMessage("too_big"));
      return;
    }

    try {
      const text = await readCsvText(file);
      if (seq !== readSeq.current) return;
      const result = planFromCsv(catalog, text);
      if ("error" in result) {
        setError(csvErrorMessage(result.error));
        return;
      }
      setPending(result.plan);
    } catch {
      if (seq !== readSeq.current) return;
      setError(csvErrorMessage("broken"));
    }
  }

  function cancelPending() {
    readSeq.current++;
    setPending(null);
    setError(null);
    importBtn.current?.focus();
  }

  const preview = pending ? summarizePlan(catalog, pending) : null;

  return (
    <Sheet
      title={hasPlan ? "Exportar e importar" : "Importar CSV"}
      subtitle="Tudo acontece no seu navegador, sem enviar nada a servidor."
      onClose={onClose}
      notice={notice}
    >
      <div className="ei-stack">
        {hasPlan && (
          <>
            <section className="ei-card">
              <h3>Baixar em CSV</h3>
              <p>Guarda o plano inteiro para levar a outro aparelho ou abrir em planilhas.</p>
              {plan && hasManual(plan) && (
                <Warning>As disciplinas adicionadas manualmente não vão para o arquivo.</Warning>
              )}
              <button type="button" className="secondary ei-btn" onClick={downloadCsv}>
                Baixar em CSV
              </button>
            </section>

            <section className="ei-card">
              <h3>Salvar em PDF</h3>
              <p>Abre a impressão do navegador. Escolha Salvar como PDF, com a folha deitada.</p>
              <button type="button" className="secondary ei-btn" disabled={printing} onClick={savePdf}>
                {printing ? "Preparando PDF..." : "Salvar em PDF"}
              </button>
            </section>
          </>
        )}

        <section className="ei-card">
          <h3>Importar CSV</h3>
          <p>
            {hasPlan
              ? "Lê um arquivo CSV salvo pelo Planejei e substitui o plano atual."
              : "Escolha um arquivo CSV salvo pelo Planejei para abrir o seu plano direto no quadro."}
          </p>
          <input
            ref={fileInput}
            type="file"
            accept=".csv,text/csv,text/plain,application/vnd.ms-excel,text/comma-separated-values"
            className="sheet-hidden"
            tabIndex={-1}
            aria-hidden="true"
            onChange={handleFileChange}
          />
          <button
            ref={importBtn}
            type="button"
            className="secondary ei-btn"
            onClick={() => fileInput.current?.click()}
          >
            {pending ? "Escolher outro arquivo" : "Importar CSV"}
          </button>

          {error && (
            <div className="ei-error" role="alert">
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 8v5M12 16v.5" />
              </svg>
              <p>{error}</p>
            </div>
          )}

          {pending && preview && (
            <div className="ei-preview">
              <h4>Resumo do arquivo</h4>
              <dl className="ei-summary">
                <div>
                  <dt>Curso</dt>
                  <dd>{preview.courseName}</dd>
                </div>
                <div>
                  <dt>Currículo</dt>
                  <dd>{preview.curriculum}</dd>
                </div>
                <div>
                  <dt>Período atual</dt>
                  <dd>{preview.currentPeriod}</dd>
                </div>
                <div>
                  <dt>Matérias</dt>
                  <dd>{count(preview.subjects, "matéria", "matérias")}</dd>
                </div>
              </dl>
              {hasPlan && (
                <Warning>Importar substitui o plano atual. Você poderá desfazer logo depois.</Warning>
              )}
              <div className="ei-confirm-actions">
                <button
                  type="button"
                  className="primary ei-btn"
                  onClick={() => onImport(pending)}
                >
                  {hasPlan ? "Substituir plano" : "Importar plano"}
                </button>
                <button type="button" className="secondary ei-btn" onClick={cancelPending}>
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </Sheet>
  );
}

function summarizePlan(catalog: Catalog, raw: Plan) {
  const plan = withPast(catalog, raw);
  const course = catalog.courses.find(({ id }) => id === plan.course);
  const version = course?.versions.find(({ id }) => id === plan.version);
  const pathway = version?.pathways.find(({ id }) => id === plan.pathway);

  const courseName = course?.name ?? plan.course;
  const curriculum = pathway ? `${plan.version}, ${readableName(pathway.name)}` : plan.version;
  const currentPeriod = periodLabel(Math.max(0, plan.currentPeriod - 1));

  const inColumns = [...(plan.past ?? []), ...plan.semesters].flat();
  const inColumnsSet = new Set(inColumns);
  const extraCompleted = plan.completed.filter((code) => !inColumnsSet.has(code)).length;
  const subjects = inColumns.length + extraCompleted;

  return { courseName, curriculum, currentPeriod, subjects };
}

const PRINT_ERROR = "Este navegador não conseguiu abrir a impressão. Tente pelo Chrome ou pelo Safari.";

function csvErrorMessage(code: CsvError) {
  switch (code) {
    case "too_big":
      return "Este arquivo passa de 200 KB. Escolha um CSV exportado pelo Planejei.";
    case "not_planejei":
      return "Este arquivo não parece ser um CSV do Planejei. Exporte o plano pelo botão Baixar em CSV e tente de novo.";
    case "newer_format":
      return "Este arquivo foi salvo em uma versão mais nova do Planejei. Atualize a página e tente de novo.";
    case "broken":
      return "Não deu para ler este arquivo: ele está vazio, cortado, corrompido ou foi editado à mão com dados que não combinam. Exporte o plano de novo e tente outra vez.";
    case "unknown_course":
      return "O curso, currículo ou percurso deste arquivo não existe na base atual. Confira se o arquivo é do Planejei.";
  }
}

async function readCsvText(file: File): Promise<string> {
  if (typeof file.arrayBuffer === "function") {
    const buffer = await file.arrayBuffer();
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    } catch {
      return new TextDecoder("windows-1252").decode(buffer);
    }
  }
  return file.text();
}
