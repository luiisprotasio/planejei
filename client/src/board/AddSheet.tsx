import { useId, useRef, useState, type JSX, type ReactNode } from "react";
import { generalCoreOf } from "../../../shared/consistency.ts";
import { generalElectives } from "../../../shared/general.ts";
import { placeSubject, studentAt } from "../../../shared/plan.ts";
import { recommend } from "../../../shared/recommend.ts";
import type { Catalog, Entry, Pathway, Plan, Profile, Suggestion } from "../../../shared/types.ts";
import { base } from "../data.ts";
import { nameOf } from "../home/facade.ts";
import { CORE } from "../plan/core.ts";
import { count } from "../plan/labels.ts";
import { Notice } from "../plan/Notice.tsx";
import { ScoresLink } from "../plan/ScoresLink.tsx";
import { fit, needsReview, themes } from "../plan/suggestionsData.ts";
import { Warning } from "../plan/Warning.tsx";
import { filterRows, normalize, pathwayRows, type Row } from "../subjects/search.ts";
import { codesIn, columnCount, doneBefore, isPast, missingFor, periodLabel } from "./columns.ts";
import { Sheet } from "./Sheet.tsx";

type Props = {
  catalog: Catalog;
  pathway: Pathway;
  plan: Plan;
  profiles: Profile[];
  /** null when the person has not chosen a period yet. */
  column: number | null;
  onChange(next: Plan, message: string): void;
  onClose(): void;
  notice?: ReactNode;
};

const THEMES = 3;
// How many of each list are shown.
const SUGGESTED = 6;
const LOCKED = 6;
const UNPUBLISHED = "Pré-requisito não publicado; confira com o colegiado.";
const OUTSIDE_NOTICE = "Não estão no currículo escolhido. Confira com o colegiado se contam para o seu curso.";
const GENERAL_CORE_NOTICE = "Matérias fora do seu percurso. Confira com o colegiado se contam e se há vaga para o seu curso.";
const names = new Intl.ListFormat("pt-BR");

const SUGGEST_URL = "https://github.com/luiisprotasio/planejei/issues/new?template=general_subject.yml";

/** `materia` is a field of .github/ISSUE_TEMPLATE/general_subject.yml. */
function suggestUrl(query: string) {
  return `${SUGGEST_URL}&${new URLSearchParams({ materia: query.trim().slice(0, 100) })}`;
}

type CatalogRow = Omit<Row, "entry"> & { entry?: Entry };

function outsideRows(catalog: Catalog, pathway: Pathway, codes: string[]): CatalogRow[] {
  return codes
    .filter((code) => !Object.hasOwn(pathway.subjects, code))
    .map((code) => {
      const name = nameOf(catalog, code);
      return { code, name, keys: [normalize(code), normalize(name)] };
    });
}

export function AddSheet({ catalog, pathway, plan, profiles, column, onChange, onClose, notice }: Props): JSX.Element {
  const periodId = useId();
  const searchId = useId();
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const current = plan.past?.length ?? 0;
  const [chosen, setChosen] = useState(current);
  const target = column ?? Math.min(chosen, columnCount(plan) - 1);
  const past = isPast(plan, target);

  const chosenAreas = [...new Set(plan.profiles)].filter((id) => profiles.some((each) => each.id === id)).slice(0, 2);
  // The common core has no electives to suggest, and a past period has no suggestions.
  const suggests = !past && plan.course !== CORE;
  const result =
    suggests && chosenAreas.length > 0
      ? recommend(catalog, fit, profiles, { ...studentAt(plan, target - current), profiles: chosenAreas })
      : null;
  // Without an area, what most courses require comes first.
  const general = suggests && !result ? generalElectives(catalog, fit, plan.course, pathway) : [];

  const done = doneBefore(plan, target);
  // To the past, nothing that is already in a column. Ahead, also what was taken and not passed.
  const inPlan = past ? codesIn(plan) : new Set(plan.semesters.flat());
  const available = (code: string) => {
    if (!Object.hasOwn(catalog.subjects, code)) return false;
    // A topic can be taken again.
    if (catalog.subjects[code]!.isTopic) return true;
    return !inPlan.has(code) && (past || !plan.completed.includes(code));
  };
  const rows = pathwayRows(catalog, pathway).filter(({ code }) => available(code));
  const found = filterRows(rows, query, "all");
  const searching = normalize(query) !== "";
  const generalCore = generalCoreOf(pathway);
  // Without a search, only what people often take for the general core, in the order of the list.
  const outsideAll = searching
    ? outsideRows(catalog, pathway, Object.keys(catalog.subjects)).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
    : outsideRows(catalog, pathway, (generalCore && catalog.generalCore) ?? []);
  const outside: CatalogRow[] = filterRows(outsideAll.filter(({ code }) => available(code)) as Row[], query, "all");
  const totalFound = found.length + outside.length;
  const exists =
    totalFound > 0 ||
    filterRows(pathwayRows(catalog, pathway), query, "all").length > 0 ||
    filterRows(outsideAll as Row[], query, "all").length > 0;
  const foundByCode = new Map(found.map((row) => [row.code, row]));
  const blocked = (row: Row) => missingFor(row.entry, done).length > 0;
  const withRows = (suggestions: Suggestion[]) =>
    suggestions.flatMap((suggestion) => {
      const row = foundByCode.get(suggestion.code);
      return row ? [{ row, suggestion }] : [];
    });

  const baseSet = new Set([...base.all, ...(base.courses[plan.course] ?? [])]);
  const isBase = (row: Row) => row.entry.period !== null && baseSet.has(row.code);
  const byPeriod = (a: Row, b: Row) => (a.entry.period! - b.entry.period!) || a.code.localeCompare(b.code);

  const required = found.filter((row) => row.entry.period !== null && !blocked(row));
  const baseUnlocked = required.filter(isBase).sort(byPeriod);
  const otherRequired = required.filter((row) => !isBase(row));
  const suggested = withRows(result?.available ?? []);
  const topicSuggestions = withRows(result?.topics ?? []);
  const lockedSuggestions = withRows(result?.blocked ?? []);
  const generalItems: Item[] = general.flatMap(({ code, courses }) => {
    const row = foundByCode.get(code);
    return row ? [{ row, reason: `Obrigatória em ${names.format(courses)}.` }] : [];
  });
  const suggestedCodes = new Set([...generalItems, ...suggested, ...topicSuggestions, ...lockedSuggestions].map(({ row }) => row.code));
  const electives = found.filter((row) => row.entry.period === null && !suggestedCodes.has(row.code));
  const locked: Item[] = [
    ...found.filter((row) => isBase(row) && blocked(row)).sort(byPeriod).map((row) => ({ row })),
    ...found.filter((row) => row.entry.period !== null && !isBase(row) && blocked(row)).map((row) => ({ row })),
    ...lockedSuggestions,
    ...generalItems.filter(({ row }) => blocked(row as Row)),
    ...electives.filter(blocked).map((row) => ({ row })),
  ];

  // The review notice is only about the suggestions that are on the screen.
  const visible = [...suggested.slice(0, SUGGESTED), ...topicSuggestions.slice(0, SUGGESTED), ...locked.slice(0, LOCKED)];
  const onScreen = visible.flatMap(({ suggestion }) => suggestion ?? []);

  const sameTerm = required.filter((row) => row.entry.period === target + 1);
  const period = periodLabel(target);

  function add({ code, name }: CatalogRow) {
    onChange(placeSubject(catalog, plan, code, target), `${name} entrou no ${period}.`);
    // The added subject leaves the list, so the keyboard goes back to the search.
    search.current?.focus();
  }

  function addSameTerm() {
    const next = sameTerm.reduce((changed, { code }) => placeSubject(catalog, changed, code, target), plan);
    onChange(next, `${sameTerm.length} obrigatórias entraram no ${period}.`);
    onClose();
  }

  function item({ row, suggestion, reason }: Item) {
    const { code, name, entry } = row;
    const { hours } = catalog.subjects[code]!;
    const missing = entry ? missingFor(entry, done) : [];
    const meta = [
      code,
      hours === null ? "carga não publicada" : `${hours} h`,
      ...(entry ? [entry.period === null ? "optativa" : `${entry.period}º período`] : []),
    ].join(" · ");
    return (
      <li key={code}>
        <div>
          <strong>{name}</strong>
          <small>{meta}</small>
          {missing.length > 0 && (
            <Warning>Falta cursar {names.format(missing.map((each) => nameOf(catalog, each)))} antes.</Warning>
          )}
          {reason && <small>{reason}</small>}
          {suggestion ? (
            <>
              {suggestion.reasons.map((reason) => (
                <small key={reason}>{reason}</small>
              ))}
              {suggestion.topics.length > 0 && <Themes titles={suggestion.topics} areas={Object.keys(suggestion.scores)} term={suggestion.topicTerm} />}
              {suggestion.warnings.map((warning) => (
                <Warning key={warning}>{warning}</Warning>
              ))}
            </>
          ) : (
            entry && !past && entry.prerequisites === null && <Warning>{UNPUBLISHED}</Warning>
          )}
        </div>
        <button type="button" className="secondary" aria-label={`Adicionar ${name}`} onClick={() => add(row)}>
          Adicionar
        </button>
      </li>
    );
  }

  const plain = (list: CatalogRow[]) => list.map((row) => ({ row }));

  return (
    <Sheet
      title="Adicionar matéria"
      subtitle={column === null ? "Escolha o período e a matéria." : `No ${period}`}
      onClose={onClose}
      notice={notice}
    >
      {column === null && (
        <div className="field">
          <label htmlFor={periodId}>Período</label>
          <select id={periodId} value={target} onChange={(event) => setChosen(Number(event.target.value))}>
            {Array.from({ length: columnCount(plan) }, (_, index) => (
              <option key={index} value={index}>
                {periodLabel(index)}
                {index === current ? " (agora)" : ""}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="field">
        <label htmlFor={searchId}>Buscar por nome ou código</label>
        <input
          ref={search}
          id={searchId}
          type="search"
          value={query}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <p className="sheet-hidden" aria-live="polite">
        {searching && count(totalFound, "matéria encontrada", "matérias encontradas")}
      </p>

      {!query && !past && sameTerm.length > 1 && (
        <button type="button" className="secondary sheet-bulk" onClick={addSameTerm}>
          Adicionar as {sameTerm.length} obrigatórias do {period}
        </button>
      )}
      {totalFound === 0 && exists && (
        <p>
          {searching
            ? "O que você buscou já está no plano ou entre as cursadas."
            : "Todas as matérias já estão no plano ou entre as cursadas."}
        </p>
      )}
      <Section title="Base do curso" items={plain(baseUnlocked)} limit={12} render={item} />
      <Section title={past ? "Obrigatórias" : "Obrigatórias liberadas"} items={plain(otherRequired)} limit={8} render={item} />
      {needsReview(onScreen) && (
        <>
          <Notice>Sugestões em revisão: as notas por área ainda não foram conferidas por alguém do curso.</Notice>
          <ScoresLink />
        </>
      )}
      <Section
        title="Básicas e gerais"
        items={generalItems.filter(({ row }) => !blocked(row as Row))}
        limit={query ? 12 : SUGGESTED}
        render={item}
      />
      <Section title="Das suas áreas" items={suggested} limit={SUGGESTED} render={item} />
      <Section title="Tópicos com tema da sua área" items={topicSuggestions} limit={SUGGESTED} render={item} />
      <Section
        title={result || generalItems.length > 0 ? "Outras optativas" : "Optativas"}
        items={plain(electives.filter((row) => !blocked(row)))}
        limit={query ? 12 : 4}
        render={item}
      />
      <Section title="Falta pré-requisito" items={locked} limit={LOCKED} render={item} />
      <Section
        title={generalCore?.name ?? "Fora do seu currículo"}
        notice={generalCore ? GENERAL_CORE_NOTICE : OUTSIDE_NOTICE}
        items={plain(outside)}
        limit={12}
        render={item}
      />
      {searching && (
        <section className="sheet-suggest" aria-label="Sugerir disciplina">
          <p>
            {exists ? "Não achou a disciplina?" : "Disciplina não incluída nesta versão."} Sugira a inclusão no GitHub. É
            preciso ter conta lá, e a sugestão fica pública.
          </p>
          <a href={suggestUrl(query)} target="_blank" rel="noopener">
            Sugerir inclusão
          </a>
        </section>
      )}
    </Sheet>
  );
}

type Item = { row: CatalogRow; suggestion?: Suggestion; reason?: string };

function Section({
  title,
  notice,
  items,
  limit,
  render,
}: {
  title: string;
  notice?: string;
  items: Item[];
  limit: number;
  render(item: Item): ReactNode;
}) {
  const id = useId();
  if (items.length === 0) return null;
  return (
    <section aria-labelledby={id}>
      <h3 id={id}>{title}</h3>
      {notice && <Notice>{notice}</Notice>}
      <ul className="sheet-list">{items.slice(0, limit).map(render)}</ul>
      {items.length > limit && <p className="sheet-more">Mais {items.length - limit}. Digite para achar.</p>}
    </section>
  );
}

function Themes({ titles, areas, term }: { titles: string[]; areas: string[]; term?: string }) {
  const all = themes(titles, areas);
  const when = term ? `de ${term}` : "de semestre anterior";
  return (
    <small>
      {count(all.length, `tema ${when} combina`, `temas ${when} combinam`)}. O tema muda a cada semestre.{" "}
      {all.length > THEMES ? `Estes são ${THEMES} deles: ` : ""}
      {names.format(all.slice(0, THEMES))}.
    </small>
  );
}
