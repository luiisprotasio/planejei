import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { Plan } from "../../../shared/types.ts";
import type { CsvError, ExportImportDeps } from "./exportImportContracts.ts";
import { exportCsvFilename, ExportImportSheet } from "./ExportImportSheet.tsx";
import { fake, fakePlan } from "./sheetsFake.tsx";

function open(
  {
    plan = fakePlan(),
    deps,
    onImport = vi.fn(),
  }: {
    plan?: Plan;
    deps?: Partial<ExportImportDeps>;
    onImport?(plan: Plan): void;
  } = {},
) {
  function Host() {
    const [shown, setShown] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setShown(true)}>
          Exportar e importar
        </button>
        {shown && (
          <ExportImportSheet
            catalog={fake}
            plan={plan}
            deps={deps}
            onImport={(next) => {
              onImport(next);
              setShown(false);
            }}
            onClose={() => setShown(false)}
          />
        )}
      </>
    );
  }
  render(<Host />);
  const opener = screen.getByRole("button", { name: "Exportar e importar" });
  opener.focus();
  fireEvent.click(opener);
  return { opener, onImport, dialog: () => screen.getByRole("dialog") };
}

function makeCsvFile(content: string, name = "plano.csv", sizeOverride?: number) {
  const file = new File([content], name, { type: "text/csv" });
  if (sizeOverride !== undefined) {
    Object.defineProperty(file, "size", { value: sizeOverride });
  }
  return file;
}

describe("exportCsvFilename", () => {
  it("formats planejei-<course>-<YYYY-MM-DD>.csv using local date", () => {
    const plan = fakePlan();
    expect(exportCsvFilename(plan, new Date(2026, 11, 5))).toBe("planejei-bcc-2026-12-05.csv");
  });
});

describe("ExportImportSheet", () => {
  it("exports CSV with the expected filename and calls printPlan for PDF", async () => {
    const plan = fakePlan();
    const planToCsv = vi.fn(() => "\uFEFFPlanejei;formato 1\n");
    const printPlan = vi.fn(async () => {});
    const createUrl = vi.fn(() => "blob:fake");
    const revokeUrl = vi.fn();
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createUrl;
    URL.revokeObjectURL = revokeUrl;
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    try {
      const { dialog } = open({ plan, deps: { planToCsv, printPlan } });
      fireEvent.click(within(dialog()).getByRole("button", { name: "Baixar em CSV" }));
      expect(planToCsv).toHaveBeenCalledWith(fake, plan);
      expect(createUrl).toHaveBeenCalledOnce();
      expect(clickSpy).toHaveBeenCalledOnce();
      expect(revokeUrl).toHaveBeenCalledWith("blob:fake");

      fireEvent.click(within(dialog()).getByRole("button", { name: "Salvar em PDF" }));
      await waitFor(() => expect(printPlan).toHaveBeenCalledWith(fake, plan));
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
      clickSpy.mockRestore();
    }
  });

  it("previews an imported plan, warns about replacement, and only imports on confirmation", async () => {
    const imported = fakePlan({
      currentPeriod: 2,
      completed: ["DCC001"],
      past: [["DCC001"]],
      semesters: [["DCC002", "DCC006"]],
    });
    const planFromCsv = vi.fn(() => ({ plan: imported }));
    const onImport = vi.fn();
    const { dialog } = open({ deps: { planFromCsv }, onImport });

    const input = dialog().querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.change(input, { target: { files: [makeCsvFile("Planejei;formato 1")] } });

    await waitFor(() => expect(within(dialog()).getByText("Ciência da Computação")).toBeTruthy());
    const text = dialog().textContent!;
    expect(text).toContain("v, Percurso");
    expect(text).toContain("2º período");
    expect(text).toContain("3 matérias");
    expect(text).toContain("substitui o plano atual");
    // Input value cleared so picking the same file again triggers onChange.
    expect(input.value).toBe("");
    // Not imported yet!
    expect(onImport).not.toHaveBeenCalled();

    fireEvent.click(within(dialog()).getByRole("button", { name: "Substituir plano" }));
    expect(onImport).toHaveBeenCalledWith(imported);
  });

  it("allows selecting the same file again after cancelling", async () => {
    const imported = fakePlan();
    const planFromCsv = vi.fn(() => ({ plan: imported }));
    const { dialog } = open({ deps: { planFromCsv } });

    const input = dialog().querySelector<HTMLInputElement>('input[type="file"]')!;
    const file = makeCsvFile("Planejei;formato 1");
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(planFromCsv).toHaveBeenCalledTimes(1));

    fireEvent.click(within(dialog()).getByRole("button", { name: "Cancelar" }));
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(planFromCsv).toHaveBeenCalledTimes(2));
  });

  it.each<[CsvError, RegExp]>([
    ["too_big", /200 KB/],
    ["not_planejei", /não parece ser um CSV do Planejei/],
    ["newer_format", /versão mais nova/],
    ["broken", /vazio, cortado ou corrompido/],
    ["unknown_course", /não existe na base atual/],
  ])("shows an actionable message for %s without changing the current plan", async (code, pattern) => {
    const onImport = vi.fn();
    const planFromCsv = vi.fn(() => ({ error: code }));
    const { dialog } = open({ deps: { planFromCsv }, onImport });

    const input = dialog().querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.change(input, { target: { files: [makeCsvFile("x")] } });

    await waitFor(() => expect(within(dialog()).getByRole("alert").textContent).toMatch(pattern));
    expect(onImport).not.toHaveBeenCalled();
  });

  it("rejects files over 200 KB before calling planFromCsv", async () => {
    const planFromCsv = vi.fn();
    const { dialog } = open({ deps: { planFromCsv } });
    const input = dialog().querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.change(input, { target: { files: [makeCsvFile("x", "big.csv", 250_000)] } });

    await waitFor(() => expect(within(dialog()).getByRole("alert").textContent).toMatch(/200 KB/));
    expect(planFromCsv).not.toHaveBeenCalled();
  });

  it("shows import-only mode without export buttons or replace warning when there is no current plan", async () => {
    const imported = fakePlan();
    const planFromCsv = vi.fn(() => ({ plan: imported }));
    const onImport = vi.fn();

    render(
      <ExportImportSheet
        catalog={fake}
        deps={{ planFromCsv }}
        onImport={onImport}
        onClose={() => {}}
      />,
    );
    const dialog = screen.getByRole("dialog", { name: "Importar CSV" });
    expect(within(dialog).queryByRole("button", { name: "Baixar em CSV" })).toBeNull();
    expect(within(dialog).queryByRole("button", { name: "Salvar em PDF" })).toBeNull();

    const input = dialog.querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.change(input, { target: { files: [makeCsvFile("Planejei;formato 1")] } });
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Importar plano" })).toBeTruthy());
    expect(dialog.textContent).not.toContain("substitui o plano atual");

    fireEvent.click(within(dialog).getByRole("button", { name: "Importar plano" }));
    expect(onImport).toHaveBeenCalledWith(imported);
  });

  it("returns focus to the opener when closed with X or Escape", () => {
    const { opener, dialog } = open();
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
