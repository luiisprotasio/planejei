import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createPlan } from "../../../shared/plan.ts";
import type { Plan } from "../../../shared/types.ts";
import { catalog } from "../data.ts";
import { preparePrint, printPlan } from "./printPlan.ts";

const setup = { course: "bcc", version: "2024", pathway: "01", profiles: ["data-ai"], currentPeriod: 4 };
const planAt = (overrides: Partial<Plan> = {}): Plan => ({ ...createPlan(catalog, setup), ...overrides });

const hosts = () => document.querySelectorAll("[data-planejei-print]");
const headStyles = () => document.querySelectorAll("style[data-planejei-print-page]");
const sheet = () => hosts()[0]!.shadowRoot!;
const all = (selector: string) => [...sheet().querySelectorAll<HTMLElement>(selector)];
const text = (element: Element | null | undefined) => element?.textContent?.replace(/\s+/g, " ").trim() ?? "";
const summary = () =>
  Object.fromEntries(all("dl > div").map((item) => [text(item.querySelector("dt")), text(item.querySelector("dd"))]));
const headings = () => all(".period").map(text);
const card = (code: string) => all("li").find((item) => item.dataset.code === code);

let print: ReturnType<typeof vi.fn>;
let loadFont: ReturnType<typeof vi.fn>;
let decode: ReturnType<typeof vi.fn>;

function touchScreen() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === "(pointer: coarse)",
    addEventListener() {},
    removeEventListener() {},
  }));
}

beforeEach(() => {
  document.title = "Meu plano | Planejei";
  print = vi.fn();
  vi.stubGlobal("print", print);
  loadFont = vi.fn(() => Promise.resolve([]));
  Object.defineProperty(document, "fonts", { configurable: true, value: { load: loadFont } });
  decode = vi.fn(() => Promise.resolve());
  HTMLImageElement.prototype.decode = decode as unknown as () => Promise<void>;
});

afterEach(() => {
  window.dispatchEvent(new Event("afterprint"));
  window.dispatchEvent(new Event("pointerdown"));
  vi.useRealTimers();
});

describe("the document", () => {
  test("has the title, the course, the curriculum, the pathway and the areas", async () => {
    await printPlan(catalog, planAt({ profiles: ["data-ai", "software"] }));

    expect(text(sheet().querySelector("h1"))).toBe("Plano de Estudos");
    expect(all(".title p").map(text)).toEqual([
      "Ciência da Computação, currículo 2024, Núcleo Geral e Avançado",
      "Áreas: Dados e IA e Engenharia de Software",
    ]);
  });

  test("has no line of areas without an area", async () => {
    await printPlan(catalog, planAt({ profiles: [] }));

    expect(all(".title p")).toHaveLength(1);
  });

  test("says which course is intended for who started in the common core", async () => {
    await printPlan(catalog, planAt({ entry: "computacao", profiles: ["data-ai"] }));

    expect(all(".title p").map(text)).toEqual([
      "Computação, currículo 2024, Núcleo Geral e Avançado",
      "Curso pretendido: Ciência da Computação",
      "Área: Dados e IA",
    ]);
  });

  test("shows every period up to the minimum, five in each row, with past, current and next apart", async () => {
    await printPlan(catalog, planAt());

    expect(all("table.row")).toHaveLength(2);
    expect(all("table.row col")).toHaveLength(10);
    expect(all("th").map((cell) => cell.className)).toEqual([
      ...["past", "past", "past", "now", "next"],
      ...["next", "next", "next", "next", "next"],
    ]);
    expect(headings()[0]).toBe("1º período270 h");
    expect(headings()[3]).toContain("4º períodoagora");
  });

  test("marks the done subjects and the elective ones", async () => {
    const elective = "DCC028";
    const plan = planAt();
    plan.semesters[1] = [elective];
    await printPlan(catalog, plan);

    const done = card(plan.completed[0]!)!;
    expect(done.className).toBe("done");
    expect(text(done)).toContain("✓ Cursada");
    expect(text(card(elective))).toContain(`${elective} · 60 h · Optativa`);
    expect(text(card(elective))).not.toContain("Cursada");
  });

  test("says that a subject of a past period was not done, and leaves it out of the totals", async () => {
    const plan = planAt();
    const [left, ...completed] = plan.completed;
    await printPlan(catalog, { ...plan, past: [[...plan.completed], [], []], completed, semesters: [[]] });

    expect(text(card(left!))).toContain("Não cursada");
    expect(summary().Cursadas).toBe(`${completed.length} de ${completed.length}`);
  });

  test("sums the plan and what was done, with the total of the curriculum", async () => {
    await printPlan(catalog, planAt());

    expect(summary()).toEqual({
      "Período atual": "4º",
      Cursadas: "15 de 15",
      "Horas no plano": "900 de 3210 h",
      "Horas cursadas": "900 h",
    });
  });

  test("shows unknown hours as unknown, in the card, the period and the totals", async () => {
    const unknown = Object.values(catalog.subjects).find(({ hours }) => hours === null)!.code;
    const plan = planAt();
    plan.semesters[0] = [unknown];
    await printPlan(catalog, plan);

    expect(text(card(unknown))).toContain(`${unknown} · carga não publicada`);
    expect(headings()[3]).toContain("0 h + 1 sem carga");
    const hours = all("dl > div")[2]!;
    expect(text(hours.querySelector("small"))).toBe("mais 1 matéria sem carga conhecida");
    expect(all("dl > div")[3]!.querySelector("small")).toBeNull();
  });

  test("writes the notices and the day", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 0, 5, 23, 30));
    await printPlan(catalog, planAt());

    expect(all("footer span").map(text)).toEqual([
      "Projeto independente, sem vínculo oficial com a UFMG.",
      "Confira os dados no SIGA antes da matrícula.",
      "Gerado em 05/01/2026",
    ]);
  });

  test("keeps a row whole only when it fits in a page", async () => {
    const codes = Object.keys(catalog.subjects).slice(100, 115);
    const plan = planAt();
    plan.semesters[2] = codes;
    await printPlan(catalog, plan);

    expect(all("table.row").map((row) => row.classList.contains("whole"))).toEqual([true, false]);
    expect(all("li")).toHaveLength(plan.completed.length + 15);
  });

  test("goes up to the maximum of periods of the curriculum, with empty places in the last row", async () => {
    const plan = planAt();
    plan.semesters = Array.from({ length: 14 }, () => []);
    await printPlan(catalog, plan);

    expect(all("table.row")).toHaveLength(4);
    expect(all(".period")).toHaveLength(17);
    expect(all("th")).toHaveLength(20);
    expect(headings()[16]).toContain("17º período");
  });

  test("treats every text of the plan as text", async () => {
    const hostile = '<img src=x onerror="alert(1)">';
    const plan = planAt({ profiles: [hostile] });
    plan.semesters[0] = [hostile, "constructor"];
    await printPlan(catalog, plan);

    expect(sheet().querySelectorAll("img")).toHaveLength(2);
    expect(text(card(hostile))).toContain(hostile);
    expect(text(card("constructor"))).toContain("carga não publicada");
    expect(all(".title p")).toHaveLength(1);
  });

  test("is always light, even with the site dark", async () => {
    document.documentElement.dataset.theme = "dark";
    await printPlan(catalog, planAt());

    expect((hosts()[0] as HTMLElement).dataset.theme).toBe("light");
    expect((hosts()[0] as HTMLElement).style.getPropertyValue("--elective")).toBe("var(--open)");
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  test("does not print a curriculum that is not in the catalog", async () => {
    await expect(printPlan(catalog, planAt({ version: "1999" }))).rejects.toThrow("currículo");
    expect(print).not.toHaveBeenCalled();
    expect(hosts()).toHaveLength(0);
  });
});

describe("printing", () => {
  test("waits for the font and the images", async () => {
    let ready!: () => void;
    loadFont.mockReturnValue(new Promise<void>((resolve) => (ready = resolve)));
    const printed = printPlan(catalog, planAt());
    await vi.waitFor(() => expect(loadFont).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(print).not.toHaveBeenCalled();

    ready();
    await printed;
    expect(print).toHaveBeenCalledOnce();
    expect(decode).toHaveBeenCalledTimes(2);
  });

  test("still prints when the mascot cannot be loaded, without a broken image", async () => {
    decode.mockImplementation(function (this: HTMLImageElement) {
      return this.className === "scene" ? Promise.reject(new Error("offline")) : Promise.resolve();
    });
    await printPlan(catalog, planAt());

    expect(print).toHaveBeenCalledOnce();
    expect(sheet().querySelector(".scene")).toBeNull();
    expect(sheet().querySelector(".logo")).not.toBeNull();
  });

  test("has the document in the page and suggests the name of the file at the moment of printing", async () => {
    let seen: unknown;
    print.mockImplementation(() => (seen = [document.title, hosts().length, headStyles().length]));
    await printPlan(catalog, planAt());

    expect(seen).toEqual(["Plano de Estudos", 1, 1]);
  });

  test("cleans everything when the browser says that printing ended", async () => {
    await printPlan(catalog, planAt());
    window.dispatchEvent(new Event("afterprint"));

    expect(hosts()).toHaveLength(0);
    expect(headStyles()).toHaveLength(0);
    expect(document.title).toBe("Meu plano | Planejei");
  });

  test.each(["pointerdown", "keydown", "hashchange"])(
    "cleans at the next %s when the browser says nothing",
    async (event) => {
      await printPlan(catalog, planAt());
      window.dispatchEvent(new Event(event));

      expect(hosts()).toHaveLength(0);
      expect(headStyles()).toHaveLength(0);
      expect(document.title).toBe("Meu plano | Planejei");
    },
  );

  test("on a phone keeps the document while the print window may still be reading it", async () => {
    touchScreen();
    await printPlan(catalog, planAt());
    window.dispatchEvent(new Event("afterprint"));
    expect(hosts()).toHaveLength(1);
    expect(document.title).toBe("Plano de Estudos");

    window.dispatchEvent(new Event("pointerdown"));
    expect(hosts()).toHaveLength(0);
    expect(document.title).toBe("Meu plano | Planejei");
  });

  test("does not undo a title that the site changed in the meantime", async () => {
    await printPlan(catalog, planAt());
    document.title = "Matérias | Planejei";
    window.dispatchEvent(new Event("pointerdown"));

    expect(document.title).toBe("Matérias | Planejei");
  });

  test("never leaves two documents, and two quick calls print once", async () => {
    touchScreen();
    await Promise.all([printPlan(catalog, planAt()), printPlan(catalog, planAt())]);
    expect(print).toHaveBeenCalledOnce();

    await printPlan(catalog, planAt());
    expect(print).toHaveBeenCalledTimes(2);
    expect(hosts()).toHaveLength(1);
    expect(headStyles()).toHaveLength(1);

    window.dispatchEvent(new Event("keydown"));
    expect(document.title).toBe("Meu plano | Planejei");
  });

  test("leaves nothing behind when the browser cannot print", async () => {
    print.mockImplementation(() => {
      throw new Error("no printing here");
    });

    await expect(printPlan(catalog, planAt())).rejects.toThrow("no printing here");
    expect(hosts()).toHaveLength(0);
    expect(headStyles()).toHaveLength(0);
    expect(document.title).toBe("Meu plano | Planejei");
  });

  test("can be prepared before the tap without touching the page", async () => {
    const before = document.documentElement.outerHTML;
    await preparePrint();

    expect(loadFont).toHaveBeenCalled();
    expect(decode).toHaveBeenCalledTimes(2);
    expect(document.documentElement.outerHTML).toBe(before);
  });
});

describe("what is loaded and what is seen", () => {
  const source = (file: string) => readFileSync(join(import.meta.dirname, file), "utf8");

  test("the document and its style are only loaded to print", () => {
    const imports = source("printPlan.ts").match(/^import (?!type ).*$/gm) ?? [];
    expect(imports).toEqual([]);
    expect(source("printPlan.ts")).toContain('import("./document.ts")');
  });

  test("on screen the document is not shown, and on paper only it is", () => {
    const page = source("page.css");
    expect(page).toMatch(/@media screen \{\s*\[data-planejei-print\] \{\s*display: none !important;/);
    expect(page).toMatch(/body > :not\(\[data-planejei-print\]\) \{\s*display: none !important;/);
    expect(page).toMatch(/size: A4 landscape/);
  });

  test("subjects and headings are never cut in the middle, and nothing has a fixed page height", () => {
    const sheetStyle = source("sheet.css");
    expect(sheetStyle).toMatch(/\bli \{[^}]*break-inside: avoid/);
    expect(sheetStyle).toMatch(/table\.whole \{[^}]*break-inside: avoid/);
    expect(sheetStyle).not.toMatch(/height: (210|297)mm/);
  });

  // A code typed by hand in a CSV can be long and have no space. Only "anywhere" lets a flex item get narrower than it.
  test("a long code with no space breaks inside its card", () => {
    expect(source("sheet.css")).toMatch(/\.meta \{[^}]*overflow-wrap: anywhere/);
  });
});
