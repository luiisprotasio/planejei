import { fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { checkConsistency } from "../../../shared/consistency.ts";
import { createPlan, startPlan } from "../../../shared/plan.ts";
import type { Catalog, Finding, Pathway, Plan } from "../../../shared/types.ts";
import { catalog as realCatalog } from "../data.ts";
import { fake, fakePathway, fakePlan } from "./sheetsFake.tsx";
import { VerifyPlan } from "./VerifyPlan.tsx";

function open(
  findings: Finding[],
  {
    catalog = fake,
    pathway = fakePathway,
    plan = fakePlan(),
    onShowColumn = vi.fn(),
  }: { catalog?: Catalog; pathway?: Pathway; plan?: Plan; onShowColumn?: (column: number) => void } = {},
) {
  function Host() {
    const [shown, setShown] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setShown(true)}>
          Verificar plano
        </button>
        {shown && (
          <VerifyPlan
            catalog={catalog}
            pathway={pathway}
            plan={plan}
            findings={findings}
            onShowColumn={(col) => {
              onShowColumn(col);
              setShown(false);
            }}
            onClose={() => setShown(false)}
          />
        )}
      </>
    );
  }
  render(<Host />);
  const opener = screen.getByRole("button", { name: "Verificar plano" });
  opener.focus();
  fireEvent.click(opener);
  return { opener, onShowColumn, dialog: () => screen.getByRole("dialog", { name: "Verificar plano" }) };
}

const forbidden = /\b(aprovad[oa]|v[aá]lid[oa]|recusad[oa])\b/i;

function realRegularPlan(courseId: string, currentPeriod = 1) {
  const course = realCatalog.courses.find(({ id }) => id === courseId)!;
  const version = course.versions.find(({ current }) => current) ?? course.versions[0]!;
  const pathway = version.pathways[0]!;
  const past = Array.from({ length: currentPeriod - 1 }, (_, i) =>
    Object.entries(pathway.subjects)
      .filter(([, entry]) => entry.period === i + 1)
      .map(([code]) => code),
  );
  const plan = startPlan(
    realCatalog,
    {
      course: course.id,
      version: version.id,
      pathway: pathway.id,
      profiles: [],
      currentPeriod,
    },
    past,
  );
  return { course, version, pathway, plan };
}

describe("VerifyPlan", () => {
  it("shows empty state with clean copy, no forbidden words, and UFMG links", () => {
    const { dialog } = open([]);
    const text = dialog().textContent!;
    expect(text).toContain("Nenhuma inconsistência encontrada.");
    expect(text).toContain("Nenhuma inconsistência encontrada no período atual e nos próximos.");
    expect(text).toContain("Quem avalia o plano é o colegiado. Confira no SIGA.");
    expect(text).not.toMatch(forbidden);
    expect(text).not.toContain("—");

    const links = within(dialog()).getAllByRole("link");
    expect(links.length).toBeGreaterThanOrEqual(3);
    for (const link of links) {
      expect(link.getAttribute("href")).toMatch(/^https:\/\/www\.ufmg\.br\//);
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toBe("noopener");
    }
  });

  it("handles unknown limits and unknown subject hours honestly without false claims", () => {
    const findings: Finding[] = [
      { rule: "max_hours", level: "check", column: 2, codes: ["DCC004"], hours: 180, limit: 480 },
      { rule: "max_hours", level: "check", column: 3, codes: [], hours: 240 },
      { rule: "min_hours", level: "check", column: 3, codes: ["DCC002"], hours: 240 },
      { rule: "max_semesters", level: "check", column: null, codes: [] },
    ];
    const { dialog } = open(findings);
    const text = dialog().textContent!;

    expect(text).toContain("Não sei a carga de Sem Dados, então não dá para confirmar o máximo");
    expect(text).toContain("O máximo de horas por período deste curso não está publicado na base.");
    expect(text).toContain("O mínimo de horas por período deste curso não está publicado na base.");
    expect(text).toContain("O tempo máximo deste curso não está publicado na base.");
    expect(text).not.toContain("passa do tempo máximo");
    expect(text).not.toContain("abaixo do mínimo");
    expect(text).not.toMatch(forbidden);
    expect(text).not.toContain("—");
  });

  it("uses pathway group names, consolidates group_hours into one item, keeps all containers (BEC 2025 and BCC 2019), and matches top count", () => {
    const { pathway, plan } = realRegularPlan("bec", 1);
    const findings = checkConsistency(realCatalog, plan);
    const rawGroupFindings = findings.filter((f) => f.rule === "group_hours");
    expect(rawGroupFindings.length).toBeGreaterThanOrEqual(5);

    const { dialog } = open(findings, { catalog: realCatalog, pathway, plan });
    const text = dialog().textContent!;

    // All group_hours consolidated into ONE item under Plano inteiro.
    const items = within(dialog()).getAllByRole("listitem").filter((li) => li.classList.contains("verify-item"));
    const checkCount = items.filter((li) => li.classList.contains("verify-check")).length;
    const problemCount = items.filter((li) => li.classList.contains("verify-problem")).length;
    expect(problemCount).toBe(0);
    expect(checkCount).toBeGreaterThan(0);
    // Top count matches the consolidated displayed items, not raw findings.
    expect(text).toContain(`${checkCount} ${checkCount === 1 ? "ponto para conferir" : "pontos para conferir"}.`);
    // Uses group names from pathway and keeps all containers including Optativas (420 h) and Núcleo Específico (3300 h).
    expect(text).toContain("Núcleo Complementar (300 h)");
    expect(text).toContain("Optativas (420 h)");
    expect(text).toContain("Optativas de Área Temática: 0 h de 240 h planejadas");
    expect(text).not.toMatch(forbidden);
    expect(text).not.toContain("—");

    // Also check BCC 2019: Optativas container stays in "Não dá para confirmar pelo quadro".
    document.body.innerHTML = "";
    const bcc2019 = realCatalog.courses.find(({ id }) => id === "bcc")!.versions.find(({ id }) => id === "2019")!;
    const bcc2019Path = bcc2019.pathways[0]!;
    const bcc2019Plan = startPlan(
      realCatalog,
      { course: "bcc", version: "2019", pathway: bcc2019Path.id, profiles: [], currentPeriod: 1 },
      [],
    );
    const { dialog: bcc19Dialog } = open(checkConsistency(realCatalog, bcc2019Plan), {
      catalog: realCatalog,
      pathway: bcc2019Path,
      plan: bcc2019Plan,
    });
    expect(bcc19Dialog().textContent).toContain("Optativas (");
    expect(bcc19Dialog().textContent).toContain("Não dá para confirmar pelo quadro:");
  });

  it("counts an outside-curriculum subject in the general core instead of an unpublished prerequisite", () => {
    const { pathway, plan } = realRegularPlan("bcc", 4);
    // Add a subject from catalog that is NOT in bcc/2024/01 (e.g. an administration/other course subject).
    const outsideCode = Object.keys(realCatalog.subjects).find((code) => !Object.hasOwn(pathway.subjects, code))!;
    const modified: Plan = {
      ...plan,
      semesters: [[outsideCode, ...plan.semesters[0]!], ...plan.semesters.slice(1)],
    };
    const findings = checkConsistency(realCatalog, modified);
    const { dialog } = open(findings, { catalog: realCatalog, pathway, plan: modified });
    const text = dialog().textContent!;

    expect(text).toContain("entra como Núcleo Geral. Confira no SIGA se ela conta e se tem pré-requisito.");
    expect(text).toMatch(/Núcleo Geral: \d+ h de 120 h planejadas\./);
    expect(text).not.toContain("tem pré-requisito não publicado na base");
  });

  it("says when the general core has subjects without known hours", () => {
    const { pathway, plan } = realRegularPlan("bcc", 4);
    const catalog = structuredClone(realCatalog);
    catalog.subjects.UNI001!.hours = null;
    const modified: Plan = { ...plan, semesters: [["UNI001"], ...plan.semesters.slice(1)] };
    const { dialog } = open(checkConsistency(catalog, modified), { catalog, pathway, plan: modified });
    expect(dialog().textContent).toContain("Núcleo Geral: 0 h de 120 h planejadas. Mais 1 matéria sem carga conhecida.");
  });

  it("does not repeat the period prefix inside each item of a period group", () => {
    const findings: Finding[] = [
      { rule: "max_hours", level: "problem", column: 4, codes: ["DCC002"], hours: 510, limit: 480 },
      { rule: "min_hours", level: "check", column: 3, codes: ["DCC002"], hours: 150, limit: 210 },
    ];
    const { dialog } = open(findings);
    const text = dialog().textContent!;
    expect(text).toContain("510 h, e o máximo do curso é 480 h.");
    expect(text).not.toContain("5º período: 510 h");
    expect(text).not.toContain("4º período: 150 h");
  });

  it("handles real plans: all 6 courses regular, >480 h, Cálculo III without prereqs, missing required, 18 periods, and common core", () => {
    // 1. All 6 courses regular grade: zero "Para resolver"
    for (const courseId of ["bcc", "bsi", "bcd", "bmc", "bec", "computacao"]) {
      document.body.innerHTML = "";
      const { pathway, plan } = realRegularPlan(courseId, 1);
      const findings = checkConsistency(realCatalog, plan);
      const { dialog } = open(findings, { catalog: realCatalog, pathway, plan });
      const text = dialog().textContent!;
      expect(text).not.toContain("Para resolver");
      expect(text).not.toMatch(forbidden);
      expect(text).not.toContain("—");
    }

    // 2. Period with >480 h in BCC
    document.body.innerHTML = "";
    const bcc = realRegularPlan("bcc", 1);
    const heavy: Plan = {
      ...bcc.plan,
      semesters: [[...bcc.plan.semesters[0]!, ...bcc.plan.semesters[1]!], ...bcc.plan.semesters.slice(2)],
    };
    const heavyDialog = open(checkConsistency(realCatalog, heavy), {
      catalog: realCatalog,
      pathway: bcc.pathway,
      plan: heavy,
    }).dialog();
    expect(heavyDialog.textContent).toContain("e o máximo do curso é 480 h");

    // 3. Cálculo III (MAT002) without prior prerequisites (in Ciência de Dados, where prereqs are published)
    document.body.innerHTML = "";
    const bcd = realRegularPlan("bcd", 1);
    const basePlan = createPlan(realCatalog, {
      course: bcd.course.id,
      version: bcd.version.id,
      pathway: bcd.pathway.id,
      profiles: [],
      currentPeriod: 1,
    });
    const noPrereq: Plan = { ...basePlan, semesters: [["MAT002"]] };
    const noPrereqDialog = open(checkConsistency(realCatalog, noPrereq), {
      catalog: realCatalog,
      pathway: bcd.pathway,
      plan: noPrereq,
    }).dialog();
    expect(noPrereqDialog.textContent).toContain("Cálculo Diferencial e Integral III pede Cálculo Diferencial e Integral II antes");

    // 4. Missing required subject
    document.body.innerHTML = "";
    const missingReq: Plan = {
      ...bcc.plan,
      semesters: [bcc.plan.semesters[0]!.slice(1), ...bcc.plan.semesters.slice(1)],
    };
    const missingDialog = open(checkConsistency(realCatalog, missingReq), {
      catalog: realCatalog,
      pathway: bcc.pathway,
      plan: missingReq,
    }).dialog();
    expect(missingDialog.textContent).toContain("Falta incluir 1 obrigatória no plano");

    // 5. 18 periods (over 17-period limit of BCC)
    document.body.innerHTML = "";
    const over18: Plan = {
      ...bcc.plan,
      semesters: [...Array.from({ length: 17 }, () => [] as string[]), bcc.plan.semesters[0]!],
    };
    const over18Dialog = open(checkConsistency(realCatalog, over18), {
      catalog: realCatalog,
      pathway: bcc.pathway,
      plan: over18,
    }).dialog();
    expect(over18Dialog.textContent).toContain("tempo máximo de 17 períodos");
  });

  it("returns focus to the opener button when closed with X or Escape", () => {
    const { opener, dialog } = open([{ rule: "max_semesters", level: "problem", column: null, codes: [], limit: 15 }]);
    expect(dialog().contains(document.activeElement)).toBe(true);
    fireEvent.click(within(dialog()).getByRole("button", { name: "Fechar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);

    fireEvent.click(opener);
    fireEvent(dialog(), new Event("cancel", { cancelable: true }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("shows each pending_required subject only once in its first period and updates the top count", () => {
    const bcc = realRegularPlan("bcc", 1);
    const compiladores = Object.keys(bcc.pathway.subjects).find((code) =>
      realCatalog.subjects[code]?.name.toUpperCase().includes("COMPILADORES I"),
    )!;
    const withoutComp: Plan = {
      ...bcc.plan,
      semesters: bcc.plan.semesters.map((codes) => codes.filter((code) => code !== compiladores)),
    };
    const findings = checkConsistency(realCatalog, withoutComp);
    // Raw findings repeat pending_required across multiple later periods.
    expect(findings.filter((f) => f.rule === "pending_required").length).toBeGreaterThan(1);

    const { dialog } = open(findings, { catalog: realCatalog, pathway: bcc.pathway, plan: withoutComp });
    const pendingItems = within(dialog())
      .getAllByRole("listitem")
      .filter((li) => li.classList.contains("verify-item") && li.textContent?.includes("obrigatória atrasada"));
    expect(pendingItems).toHaveLength(1);

    // Top count matches the exact number of rendered items.
    const items = within(dialog()).getAllByRole("listitem").filter((li) => li.classList.contains("verify-item"));
    const problems = items.filter((li) => li.classList.contains("verify-problem")).length;
    const checks = items.filter((li) => li.classList.contains("verify-check")).length;
    expect(dialog().textContent).toContain(`${problems} ${problems === 1 ? "ponto" : "pontos"} para resolver e ${checks} para conferir.`);
  });

  it("omits a group_hours list line when the shortfall is fully explained by missing_required, and keeps it when more is missing", () => {
    const bcc = realRegularPlan("bcc", 1);
    const pds1 = bcc.plan.semesters[0]![0]!;
    const missingOne: Plan = {
      ...bcc.plan,
      semesters: [bcc.plan.semesters[0]!.slice(1), ...bcc.plan.semesters.slice(1)],
    };
    const { dialog } = open(checkConsistency(realCatalog, missingOne), {
      catalog: realCatalog,
      pathway: bcc.pathway,
      plan: missingOne,
    });
    const text = dialog().textContent!;
    expect(text).toContain("Falta incluir 1 obrigatória no plano");
    // Obrigatórias shortfall is entirely from the removed required subject, so it must not be repeated in group_hours.
    expect(text).not.toContain("Obrigatórias:");
    // Optativas is NOT explained by missing_required, so it stays.
    expect(text).toContain("Optativas: 0 h de 810 h planejadas.");

    // If more is missing than just the cited required subject (e.g. 1800 h vs 1980 h with only 60 h missing_required),
    // the Obrigatórias group line stays.
    document.body.innerHTML = "";
    const extraShortfall: Finding[] = [
      { rule: "missing_required", level: "problem", column: null, codes: [pds1] },
      { rule: "group_hours", level: "check", column: null, codes: [], group: "OB", hours: 1800, limit: 1980 },
    ];
    const { dialog: keptDialog } = open(extraShortfall, {
      catalog: realCatalog,
      pathway: bcc.pathway,
      plan: missingOne,
    });
    expect(keptDialog().textContent).toContain("Obrigatórias: 1800 h de 1980 h planejadas.");
  });

  it("uses equal 8 px spacing between badge and text or list without extra paragraph margin", () => {
    const css = readFileSync(join(import.meta.dirname, "verifyPlan.css"), "utf8");
    expect(css).toMatch(/\.verify-item\s*\{[^}]*gap:\s*8px;/);
    expect(css).toMatch(/\.sheet\s+\.verify-text\s*\{[^}]*margin:\s*0;/);
  });

  it("never claims below minimum when hours or limit is missing in min_hours or group_hours", () => {
    const findings: Finding[] = [
      { rule: "min_hours", level: "check", column: 2, codes: ["DCC002"], limit: 210 },
      { rule: "group_hours", level: "check", column: null, codes: [], group: "OB" },
    ];
    const { dialog } = open(findings);
    const text = dialog().textContent!;
    expect(text).toContain("Não dá para confirmar o mínimo de horas deste período.");
    expect(text).toContain("Não dá para confirmar pelo quadro:");
    expect(text).not.toContain("abaixo do mínimo");
  });
});
