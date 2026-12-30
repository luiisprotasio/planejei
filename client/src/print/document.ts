import logo from "../../../brand/planejei-logo-light.svg";
import scene from "../../../brand/mascote/no-boas-vindas-light.svg";
import { isDone, semesterHours, withPast } from "../../../shared/plan.ts";
import type { Catalog, Pathway, Plan } from "../../../shared/types.ts";
import { profiles } from "../data.ts";
import { nameOf, readableName } from "../home/facade.ts";
import { CORE, startedInCore } from "../plan/core.ts";
import { generalCoreName } from "../plan/issues.ts";
import { count } from "../plan/labels.ts";
import pageStyle from "./page.css?inline";
import sheetStyle from "./sheet.css?inline";

const PER_ROW = 5;
/** A row with more subjects in a period than this can be taller than the first page, so it may be split. */
const WHOLE_ROW = 8;

type Child = Node | string | false | null | undefined;

/** Every text goes in as a text node: the plan and the catalog are never read as HTML. */
function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, ...children: Child[]) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children.filter((child) => child !== false && child !== null && child !== undefined));
  return node;
}

function image(className: string, source: string, alt: string) {
  const node = element("img", className);
  node.alt = alt;
  node.src = source;
  return node;
}

/** Waits for the font and the images. What does not come is left out, and the plan prints all the same. */
export async function loadAssets(images = [image("logo", logo, "Planejei"), image("scene", scene, "")]) {
  await Promise.allSettled([
    ...[400, 600, 700].map((weight) => document.fonts.load(`${weight} 8pt "Ubuntu Sans"`)),
    // Without the mascot there is no broken image; the logo keeps its name in text.
    ...images.map((node) => node.decode().catch(() => node.className === "scene" && node.remove())),
  ]);
}

export async function buildDocument(catalog: Catalog, stored: Plan) {
  const course = catalog.courses.find(({ id }) => id === stored.course);
  const version = course?.versions.find(({ id }) => id === stored.version);
  const pathway = version?.pathways.find(({ id }) => id === stored.pathway);
  if (!course || !version || !pathway) throw new Error("O currículo deste plano não está mais no catálogo.");

  // The same columns as the board.
  const plan = withPast(catalog, stored);
  const current = plan.past!.length;
  const columns = [...plan.past!, ...plan.semesters].map((codes, column) => ({
    column,
    codes,
    state: column < current ? "past" : column === current ? "now" : "next",
    cards: codes.map((code) => ({ code, done: isDone(plan, code, column) })),
  }));

  // What was not done in a past period is shown, but is neither done nor still to do.
  const counted = columns.flatMap(({ cards, state }) => cards.filter(({ done }) => done || state !== "past"));
  const done = counted.filter((card) => card.done);
  const planHours = semesterHours(catalog, counted.map(({ code }) => code));
  const doneHours = semesterHours(catalog, done.map(({ code }) => code));

  const inCore = startedInCore(plan);
  const title = (inCore && catalog.courses.find(({ id }) => id === CORE)?.name) || course.name;
  const areas = plan.profiles.flatMap((id) => profiles.find((profile) => profile.id === id)?.name ?? []);

  const logoImage = image("logo", logo, "Planejei");
  const sceneImage = image("scene", scene, "");
  const header = element(
    "header",
    "",
    element(
      "div",
      "title",
      logoImage,
      element("h1", "", "Plano de Estudos"),
      element("p", "", `${title}, currículo ${version.id}, ${readableName(pathway.name)}`),
      inCore && plan.course !== CORE && element("p", "", `Curso pretendido: ${course.name}`),
      areas.length > 0 && element("p", "", `${areas.length === 1 ? "Área" : "Áreas"}: ${areas.join(" e ")}`),
    ),
    element(
      "dl",
      "",
      figure("Período atual", `${plan.currentPeriod}º`),
      figure("Cursadas", `${done.length} de ${counted.length}`),
      figure("Horas no plano", `${planHours.known} de ${version.totalHours} h`, planHours.unknown),
      figure("Horas cursadas", `${doneHours.known} h`, doneHours.unknown),
    ),
    sceneImage,
  );

  const rows = Array.from({ length: Math.ceil(columns.length / PER_ROW) }, (_, row) =>
    periodsRow(catalog, pathway, columns.slice(row * PER_ROW, (row + 1) * PER_ROW)),
  );

  const footer = element(
    "footer",
    "",
    element("span", "", "Projeto independente, sem vínculo oficial com a UFMG."),
    element("span", "", "Confira os dados no SIGA antes da matrícula."),
    element("span", "", `Gerado em ${today()}`),
  );

  // The head and the foot of this table repeat in every page: they are the top and bottom margins.
  const sheet = element(
    "table",
    "sheet",
    element("thead", "", element("tr", "", element("td", "", element("div", "top")))),
    element("tbody", "", element("tr", "", element("td", "", header, ...rows))),
    element("tfoot", "", element("tr", "", element("td", "", element("div", "bottom")))),
  );

  const host = document.createElement("div");
  host.setAttribute("data-planejei-print", "");
  // Always the light colors of the brand, even with the site dark.
  host.dataset.theme = "light";
  // The blue of "Optativa" is only used on paper. It is named here, and not in sheet.css, because motion.test.ts
  // takes each token in a .css file for a color of the screen, which has to fade with the theme.
  host.style.setProperty("--elective", "var(--open)");
  // Its own tree, so the style of the site does not reach the document.
  host.attachShadow({ mode: "open" }).append(element("style", "", sheetStyle), sheet, footer);

  const style = element("style", "", pageStyle);
  style.setAttribute("data-planejei-print-page", "");

  await loadAssets([logoImage, sceneImage]);
  return { host, style };
}

function figure(name: string, value: string, unknown = 0) {
  return element(
    "div",
    "",
    element("dt", "", name),
    element("dd", "", value),
    unknown > 0 && element("small", "", `mais ${count(unknown, "matéria", "matérias")} sem carga conhecida`),
  );
}

type Column = { column: number; codes: string[]; state: string; cards: { code: string; done: boolean }[] };

/** Five periods in a table, so that their names repeat when a long one goes on in another page. */
function periodsRow(catalog: Catalog, pathway: Pathway, columns: Column[]) {
  const places = Array.from({ length: PER_ROW }, (_, place) => columns[place]);
  const tallest = Math.max(...columns.map(({ cards }) => cards.length));

  const heading = ({ column, codes, state }: Column) => {
    const { known, unknown } = semesterHours(catalog, codes);
    return element(
      "div",
      "period",
      element("span", "node"),
      element("span", "", `${column + 1}º período`),
      state === "now" && element("mark", "", "agora"),
      element("small", "", `${known} h`, unknown > 0 && element("span", "", ` + ${unknown} sem carga`)),
    );
  };

  const subject = ({ code, done }: Column["cards"][number], state: string) => {
    const hours = Object.hasOwn(catalog.subjects, code) ? catalog.subjects[code]!.hours : null;
    const elective = Object.hasOwn(pathway.subjects, code) && pathway.subjects[code]!.period === null;
    const tag = elective ? "Optativa" : generalCoreName(catalog, pathway, code);
    const card = element(
      "li",
      done ? "done" : "",
      element("b", "", nameOf(catalog, code)),
      element(
        "span",
        "meta",
        `${code} · ${hours === null ? "carga não publicada" : `${hours} h`}${tag ? " · " : ""}`,
        tag && element("em", "", tag),
        done ? element("i", "", "✓ Cursada") : state === "past" && element("i", "left", "Não cursada"),
      ),
    );
    card.dataset.code = code;
    return card;
  };

  return element(
    "table",
    tallest > WHOLE_ROW ? "row" : "row whole",
    element("colgroup", "", ...places.map(() => element("col", ""))),
    element(
      "thead",
      "",
      element("tr", "", ...places.map((place) => element("th", place?.state ?? "", place && heading(place)))),
    ),
    element(
      "tbody",
      "",
      element(
        "tr",
        "",
        ...places.map((place) =>
          element(
            "td",
            "",
            place && element("ul", "", ...place.cards.map((card) => subject(card, place.state))),
            place?.cards.length === 0 && element("p", "none", "Sem matérias"),
          ),
        ),
      ),
    ),
  );
}

function today() {
  return new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}
