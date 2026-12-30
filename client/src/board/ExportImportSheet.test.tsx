import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Plan } from "../../../shared/types.ts";
import { MAX_CSV_BYTES, planToCsv } from "../planCsv.ts";
import { preparePrint, printPlan } from "../print/printPlan.ts";
import { exportCsvFilename, ExportImportSheet } from "./ExportImportSheet.tsx";
import { fake, fakePlan } from "./sheetsFake.tsx";

vi.mock("../print/printPlan.ts", () => ({
  preparePrint: vi.fn(async () => {}),
  printPlan: vi.fn(async () => {}),
}));

const preparePrintMock = vi.mocked(preparePrint);
const printPlanMock = vi.mocked(printPlan);

beforeEach(() => {
  preparePrintMock.mockReset().mockResolvedValue(undefined);
  printPlanMock.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal("print", vi.fn());
});

function open(
  {
    plan = fakePlan(),
    onImport = vi.fn(),
  }: {
    plan?: Plan;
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

function makeCsvFile(content: string | Uint8Array<ArrayBuffer>, name = "plano.csv", sizeOverride?: number) {
  const file = new File([content], name, { type: "text/csv" });
  if (sizeOverride !== undefined) {
    Object.defineProperty(file, "size", { value: sizeOverride });
  }
  return file;
}

/** Encodes a string as single-byte Windows-1252 (sufficient for Latin-1 Portuguese characters). */
function encodeWindows1252(text: string): Uint8Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(text.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < text.length; i++) {
    bytes[i] = text.charCodeAt(i) & 0xff;
  }
  return bytes;
}

describe("exportCsvFilename", () => {
  it("formats planejei-<course>-<YYYY-MM-DD>.csv using local date", () => {
    const plan = fakePlan();
    expect(exportCsvFilename(plan, new Date(2026, 11, 5))).toBe("planejei-bcc-2026-12-05.csv");
  });
});

describe("ExportImportSheet", () => {
  it("exports real CSV with the expected filename, prepares print on open, and calls printPlan for PDF", async () => {
    const plan = fakePlan();
    let downloadedBlob: Blob | undefined;
    const createUrl = vi.fn((blob: Blob) => {
      downloadedBlob = blob;
      return "blob:fake";
    });
    const revokeUrl = vi.fn();
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createUrl as typeof URL.createObjectURL;
    URL.revokeObjectURL = revokeUrl;
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    try {
      const { dialog } = open({ plan });
      expect(preparePrintMock).toHaveBeenCalledOnce();
      expect(dialog().textContent).toContain(
        "Abre a impressão do navegador. Escolha Salvar como PDF, com a folha deitada.",
      );

      fireEvent.click(within(dialog()).getByRole("button", { name: "Baixar em CSV" }));
      expect(createUrl).toHaveBeenCalledOnce();
      expect(downloadedBlob).toBeInstanceOf(Blob);
      expect(downloadedBlob!.size).toBeGreaterThan(20);
      expect(clickSpy).toHaveBeenCalledOnce();
      // Kept alive for Safari so the download isn't cancelled immediately.
      expect(revokeUrl).not.toHaveBeenCalled();

      fireEvent.click(within(dialog()).getByRole("button", { name: "Salvar em PDF" }));
      await waitFor(() => expect(printPlanMock).toHaveBeenCalledWith(fake, plan));
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
      clickSpy.mockRestore();
    }
  });

  it("ignores preparePrint failure and passes the updated plan to printPlan after reopening", async () => {
    preparePrintMock.mockRejectedValueOnce(new Error("preload failed"));
    const first = fakePlan({ semesters: [["DCC002"]] });
    const updated = fakePlan({ semesters: [["DCC002", "DCC006"]] });

    function Host() {
      const [plan, setPlan] = useState(first);
      const [shown, setShown] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setShown(true)}>
            Exportar e importar
          </button>
          <button type="button" onClick={() => setPlan(updated)}>
            Mudar plano
          </button>
          {shown && (
            <ExportImportSheet
              catalog={fake}
              plan={plan}
              onImport={() => {}}
              onClose={() => setShown(false)}
            />
          )}
        </>
      );
    }

    render(<Host />);
    fireEvent.click(screen.getByRole("button", { name: "Exportar e importar" }));
    expect(preparePrintMock).toHaveBeenCalledTimes(1);
    // Preload failure is silent and button still prints the current plan.
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Salvar em PDF" }));
    await waitFor(() => expect(printPlanMock).toHaveBeenLastCalledWith(fake, first));

    // Close, change the plan, reopen, and print again: printPlan gets the updated plan.
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Fechar" }));
    fireEvent.click(screen.getByRole("button", { name: "Mudar plano" }));
    fireEvent.click(screen.getByRole("button", { name: "Exportar e importar" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Salvar em PDF" }));
    await waitFor(() => expect(printPlanMock).toHaveBeenLastCalledWith(fake, updated));
  });

  it("shows the print guidance when printPlan rejects or window.print is unavailable", async () => {
    const expected = "Este navegador não conseguiu abrir a impressão. Tente pelo Chrome ou pelo Safari.";
    printPlanMock.mockRejectedValueOnce(new Error("no print"));
    const { dialog } = open();

    fireEvent.click(within(dialog()).getByRole("button", { name: "Salvar em PDF" }));
    await waitFor(() => expect(within(dialog()).getByRole("alert").textContent).toBe(expected));

    // Also when window.print itself is missing.
    vi.stubGlobal("print", undefined);
    fireEvent.click(within(dialog()).getByRole("button", { name: "Salvar em PDF" }));
    await waitFor(() => expect(within(dialog()).getByRole("alert").textContent).toBe(expected));
  });

  it("revokes the CSV object URL only after 60 seconds", () => {
    vi.useFakeTimers();
    const createUrl = vi.fn(() => "blob:delayed");
    const revokeUrl = vi.fn();
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createUrl as typeof URL.createObjectURL;
    URL.revokeObjectURL = revokeUrl;
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    try {
      const { dialog } = open();
      fireEvent.click(within(dialog()).getByRole("button", { name: "Baixar em CSV" }));
      expect(revokeUrl).not.toHaveBeenCalled();
      vi.advanceTimersByTime(59_999);
      expect(revokeUrl).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(revokeUrl).toHaveBeenCalledWith("blob:delayed");
    } finally {
      vi.useRealTimers();
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
      clickSpy.mockRestore();
    }
  });

  it("includes Android and Windows CSV MIME types in accept", () => {
    const { dialog } = open();
    const input = dialog().querySelector<HTMLInputElement>('input[type="file"]')!;
    const accepted = input.accept.split(",").map((item) => item.trim());
    expect(accepted).toEqual(
      expect.arrayContaining([
        ".csv",
        "text/csv",
        "text/plain",
        "application/vnd.ms-excel",
        "text/comma-separated-values",
      ]),
    );
  });

  it("keeps the latest chosen file when an earlier read finishes last, and discards reads after close", async () => {
    const firstPlan = fakePlan({ currentPeriod: 2, completed: ["DCC001"], past: [["DCC001"]], semesters: [["DCC002"]] });
    const secondPlan = fakePlan({
      currentPeriod: 3,
      completed: ["DCC001", "DCC002"],
      past: [["DCC001"], ["DCC002"]],
      semesters: [["DCC006"]],
    });

    let resolveFirst!: (buf: ArrayBuffer) => void;
    const firstFile = makeCsvFile("", "primeiro.csv");
    firstFile.arrayBuffer = () => new Promise<ArrayBuffer>((resolve) => { resolveFirst = resolve; });

    const secondFile = makeCsvFile(planToCsv(fake, secondPlan), "segundo.csv");

    const onImport = vi.fn();
    const { dialog } = open({ onImport });
    const input = dialog().querySelector<HTMLInputElement>('input[type="file"]')!;

    fireEvent.change(input, { target: { files: [firstFile] } });
    fireEvent.change(input, { target: { files: [secondFile] } });

    await waitFor(() => expect(dialog().textContent).toContain("3º período"));

    // Now the first (slower) file finishes reading: it must NOT overwrite the second one.
    const firstBytes = new TextEncoder().encode(planToCsv(fake, firstPlan));
    await act(async () => {
      resolveFirst(firstBytes.buffer.slice(firstBytes.byteOffset, firstBytes.byteOffset + firstBytes.byteLength));
    });

    expect(dialog().textContent).toContain("3º período");
    expect(dialog().textContent).not.toContain("2º período");

    // Closing while a read is in flight discards it cleanly.
    let resolveClosing!: (buf: ArrayBuffer) => void;
    const slowFile = makeCsvFile("", "lento.csv");
    slowFile.arrayBuffer = () => new Promise<ArrayBuffer>((resolve) => { resolveClosing = resolve; });

    fireEvent.change(input, { target: { files: [slowFile] } });
    fireEvent.click(within(dialog()).getByRole("button", { name: "Fechar" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    await act(async () => {
      resolveClosing(firstBytes.buffer.slice(firstBytes.byteOffset, firstBytes.byteOffset + firstBytes.byteLength));
    });
    expect(onImport).not.toHaveBeenCalled();
  });

  it("previews a real exported CSV, warns about replacement, and only imports on confirmation", async () => {
    const imported = fakePlan({
      currentPeriod: 2,
      completed: ["DCC001"],
      past: [["DCC001"]],
      semesters: [["DCC002", "DCC006"]],
    });
    const csv = planToCsv(fake, imported);
    const onImport = vi.fn();
    const { dialog } = open({ onImport });

    const input = dialog().querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.change(input, { target: { files: [makeCsvFile(csv)] } });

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

  it("decodes Windows-1252 CSV files when strict UTF-8 decoding fails", async () => {
    const imported = fakePlan({
      currentPeriod: 2,
      completed: ["DCC001"],
      past: [["DCC001"]],
      semesters: [["DCC002"]],
    });
    // Strip UTF-8 BOM and encode accents (Currículo, Período, Áreas, Não) as Windows-1252 bytes.
    const raw = planToCsv(fake, imported).replace(/^\uFEFF/, "");
    const bytes = encodeWindows1252(raw);
    const file = makeCsvFile(bytes, "excel-win1252.csv");
    // Ensure arrayBuffer returns the exact raw bytes in jsdom.
    file.arrayBuffer = async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);

    const onImport = vi.fn();
    const { dialog } = open({ onImport });
    const input = dialog().querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => expect(within(dialog()).getByRole("button", { name: "Substituir plano" })).toBeTruthy());
    fireEvent.click(within(dialog()).getByRole("button", { name: "Substituir plano" }));
    expect(onImport).toHaveBeenCalledWith(imported);
  });

  it("allows selecting the same file again after cancelling", async () => {
    const csv = planToCsv(fake, fakePlan());
    const { dialog } = open();

    const input = dialog().querySelector<HTMLInputElement>('input[type="file"]')!;
    const file = makeCsvFile(csv);
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(within(dialog()).getByRole("button", { name: "Substituir plano" })).toBeTruthy());

    fireEvent.click(within(dialog()).getByRole("button", { name: "Cancelar" }));
    expect(within(dialog()).queryByRole("button", { name: "Substituir plano" })).toBeNull();

    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(within(dialog()).getByRole("button", { name: "Substituir plano" })).toBeTruthy());
  });

  it.each<[string, string, RegExp]>([
    ["not_planejei", "nome;idade\nAna;20\n", /não parece ser um CSV do Planejei/],
    ["newer_format", "Planejei;formato 2\r\nFim do plano\r\n", /versão mais nova/],
    ["broken", "Planejei;formato 1\r\nCurso;curso bcc\r\n", /editado à mão/],
    [
      "unknown_course",
      planToCsv(fake, fakePlan()).replace("curso bcc", "curso inexistente"),
      /não existe na base atual/,
    ],
  ])("shows an actionable message for real %s error without changing the current plan", async (_code, content, pattern) => {
    const onImport = vi.fn();
    const { dialog } = open({ onImport });

    const input = dialog().querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.change(input, { target: { files: [makeCsvFile(content)] } });

    await waitFor(() => expect(within(dialog()).getByRole("alert").textContent).toMatch(pattern));
    if (content.includes("curso inexistente")) {
      expect(within(dialog()).getByRole("alert").textContent).not.toMatch(/área/i);
    }
    expect(onImport).not.toHaveBeenCalled();
  });

  it("rejects files over MAX_CSV_BYTES before reading file contents", async () => {
    const file = makeCsvFile("x", "big.csv", MAX_CSV_BYTES + 1);
    const arrayBufferSpy = vi.fn();
    const textSpy = vi.fn();
    file.arrayBuffer = arrayBufferSpy;
    file.text = textSpy;

    const { dialog } = open();
    const input = dialog().querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => expect(within(dialog()).getByRole("alert").textContent).toMatch(/200 KB/));
    expect(arrayBufferSpy).not.toHaveBeenCalled();
    expect(textSpy).not.toHaveBeenCalled();
  });

  it("shows import-only mode without export buttons or replace warning when there is no current plan", async () => {
    const imported = fakePlan();
    const csv = planToCsv(fake, imported);
    const onImport = vi.fn();

    render(<ExportImportSheet catalog={fake} onImport={onImport} onClose={() => {}} />);
    expect(preparePrintMock).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog", { name: "Importar CSV" });
    expect(within(dialog).queryByRole("button", { name: "Baixar em CSV" })).toBeNull();
    expect(within(dialog).queryByRole("button", { name: "Salvar em PDF" })).toBeNull();

    const input = dialog.querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.change(input, { target: { files: [makeCsvFile(csv)] } });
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
