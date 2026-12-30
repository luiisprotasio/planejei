import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { Finding } from "./consistency.ts";
import { fake } from "./sheetsFake.tsx";
import { VerifyPlan } from "./VerifyPlan.tsx";

function open(findings: Finding[], onShowColumn = vi.fn()) {
  const onClose = vi.fn();
  function Host() {
    const [shown, setShown] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setShown(true)}>
          Verificar plano
        </button>
        {shown && (
          <VerifyPlan
            catalog={fake}
            findings={findings}
            onShowColumn={(col) => {
              onShowColumn(col);
              setShown(false);
            }}
            onClose={() => {
              onClose();
              setShown(false);
            }}
          />
        )}
      </>
    );
  }
  render(<Host />);
  const opener = screen.getByRole("button", { name: "Verificar plano" });
  opener.focus();
  fireEvent.click(opener);
  return { opener, onShowColumn, onClose, dialog: () => screen.getByRole("dialog", { name: "Verificar plano" }) };
}

const forbidden = /\b(aprovad[oa]|v[aá]lid[oa]|recusad[oa])\b/i;

describe("VerifyPlan", () => {
  it("shows empty state without forbidden words and includes UFMG links and colegiado note", () => {
    const { dialog } = open([]);
    const text = dialog().textContent!;
    expect(text).toContain("Nenhuma inconsistência encontrada.");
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

  it("shows counts, groups whole-plan findings first and then periods in order, and renders every rule and level", () => {
    const findings: Finding[] = [
      { rule: "min_hours", level: "check", column: 3, codes: ["DCC002"], hours: 150, limit: 210 },
      { rule: "max_hours", level: "problem", column: 4, codes: ["DCC002", "DCC006"], hours: 510, limit: 480 },
      { rule: "max_semesters", level: "problem", column: null, codes: [], limit: 17 },
      { rule: "prerequisite", level: "problem", column: 3, codes: ["DCC003"], missing: ["DCC002"] },
      { rule: "prerequisite", level: "check", column: 4, codes: ["DCC004"] },
      { rule: "three_periods", level: "problem", column: 4, codes: ["DCC001", "DCC006"] },
      { rule: "pending_required", level: "check", column: 3, codes: ["DCC006"], missing: ["DCC002"] },
      { rule: "missing_required", level: "problem", column: null, codes: ["DCC003"] },
      { rule: "group_hours", level: "check", column: null, codes: [], hours: 60, limit: 120, group: "Núcleo Geral" },
      { rule: "unknown_subject", level: "check", column: 2, codes: ["XYZ999"] },
    ];

    const { dialog, onShowColumn } = open(findings);
    const text = dialog().textContent!;

    // 5 problem + 5 check
    expect(text).toContain("5 pontos para resolver e 5 para conferir.");
    expect(text).not.toMatch(forbidden);
    expect(text).not.toContain("—");

    // Group headings in order: Plano inteiro, 3º período (col 2), 4º período (col 3), 5º período (col 4).
    const headings = within(dialog())
      .getAllByRole("heading", { level: 3 })
      .map((h) => h.textContent);
    expect(headings.slice(0, 4)).toEqual(["Plano inteiro", "3º período", "4º período", "5º período"]);

    // Specific texts with numbers and student language
    expect(text).toContain("510 h");
    expect(text).toContain("480 h");
    expect(text).toContain("150 h");
    expect(text).toContain("210 h");
    expect(text).toContain("17 períodos");
    expect(text).toContain("Algoritmos");
    expect(text).toContain("Estruturas de Dados");
    expect(text).toContain("pré-requisito não publicado");
    expect(text).toContain("três períodos seguidos");
    expect(text).toContain("obrigatória atrasada");
    expect(text).toContain("Núcleo Geral");
    expect(text).toContain("XYZ999");

    // Both level badges have word + icon
    expect(within(dialog()).getAllByText("Para resolver")).toHaveLength(5);
    expect(within(dialog()).getAllByText("Para conferir")).toHaveLength(5);

    // Whole-plan items do NOT have "Ver no quadro"; period items DO.
    const goButtons = within(dialog()).getAllByRole("button", { name: /Ver .* no quadro/ });
    expect(goButtons).toHaveLength(3); // one per period section (cols 2, 3, 4)

    fireEvent.click(within(dialog()).getByRole("button", { name: "Ver 5º período no quadro" }));
    expect(onShowColumn).toHaveBeenCalledWith(4);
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
});
