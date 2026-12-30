import { useLayoutEffect, useMemo, useRef, useState, type JSX, type ReactNode } from "react";
import type { Catalog, Course, Fit, FitEntry, Pathway, Profile, Subject } from "../../../shared/types.ts";
import { Sheet } from "../board/Sheet.tsx";
import { profiles as defaultProfiles } from "../data.ts";
import { nameOf, readableName } from "../home/facade.ts";
import { isManual } from "../manual.ts";
import { generalCoreName } from "../plan/issues.ts";
import { fit as defaultFit, themes } from "../plan/suggestionsData.ts";
import { Warning } from "../plan/Warning.tsx";
import "./subjectCard.css";

/** Maximum number of items shown before collapsing a long lock list. */
const LOCK_PREVIEW = 5;

export type SubjectCardProps = {
  catalog: Catalog;
  pathway: Pathway;
  code: string;
  /** Optional: only passed by "Meu plano". Consulta never reads or mutates the plan. */
  completed?: string[];
  userProfiles?: string[];
  profilesList?: Profile[];
  fitData?: Fit;
  topControls?: ReactNode;
  bottomControls?: ReactNode;
  notice?: ReactNode;
  onClose(): void;
};

type Level = "main" | "notes";

type LockItem = {
  code: string;
  name: string;
  required: boolean;
  done: boolean;
};

export function SubjectCard({
  catalog,
  pathway,
  code,
  completed,
  userProfiles,
  profilesList = defaultProfiles,
  fitData = defaultFit,
  topControls,
  bottomControls,
  notice,
  onClose,
}: SubjectCardProps): JSX.Element {
  const [level, setLevel] = useState<Level>("main");
  const [direction, setDirection] = useState<"forward" | "back" | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const notesBtnRef = useRef<HTMLButtonElement>(null);
  const backBtnRef = useRef<HTMLButtonElement>(null);
  const savedScroll = useRef(0);

  // The code may come from a saved plan, so it may be anything.
  const subject = Object.hasOwn(catalog.subjects, code) ? catalog.subjects[code] : undefined;
  const entry = Object.hasOwn(pathway.subjects, code) ? pathway.subjects[code] : undefined;
  const name = nameOf(catalog, code);

  const hours = subject?.hours == null ? "carga não publicada" : `${subject.hours} h`;
  const groupName = entry && (pathway.groups.find(({ id }) => id === entry.group)?.name ?? entry.group);
  const generalCore = generalCoreName(catalog, pathway, code);
  const kind = !entry ? (generalCore ? ` · ${generalCore}` : "") : entry.period === null ? " · optativa" : ` · obrigatória do ${entry.period}º`;

  const completedSet = useMemo(() => new Set(completed ?? []), [completed]);
  const userAreaSet = useMemo(() => new Set(userProfiles ?? []), [userProfiles]);

  const prerequisites = useMemo<LockItem[] | null>(() => {
    if (!entry || entry.prerequisites === null) return null;
    return entry.prerequisites.map((each) => ({
      code: each,
      name: nameOf(catalog, each),
      required: Object.hasOwn(pathway.subjects, each) && pathway.subjects[each]!.period !== null,
      done: completedSet.has(each),
    }));
  }, [catalog, pathway, entry, completedSet]);

  const { unlocks, someUnpublished } = useMemo(() => {
    const items: LockItem[] = [];
    let unpublished = false;
    for (const [otherCode, otherEntry] of Object.entries(pathway.subjects)) {
      if (otherEntry.prerequisites === null) {
        unpublished = true;
        continue;
      }
      if (otherEntry.prerequisites.includes(code)) {
        items.push({
          code: otherCode,
          name: nameOf(catalog, otherCode),
          required: otherEntry.period !== null,
          done: false,
        });
      }
    }
    items.sort(
      (a, b) =>
        Number(b.required) - Number(a.required) ||
        (pathway.subjects[a.code]?.period ?? Infinity) - (pathway.subjects[b.code]?.period ?? Infinity) ||
        a.name.localeCompare(b.name, "pt-BR"),
    );
    return { unlocks: items, someUnpublished: unpublished };
  }, [catalog, pathway, code]);

  const courseRoles = useMemo(
    () => catalog.courses.map((course) => roleInCourse(course, code)),
    [catalog.courses, code],
  );

  // Restore scroll and focus cleanly when switching between Level 1 and Level 2.
  useLayoutEffect(() => {
    if (direction === null) return;
    const body = bodyRef.current;
    if (level === "notes") {
      if (body) body.scrollTop = 0;
      backBtnRef.current?.focus({ preventScroll: true });
    } else {
      if (body) body.scrollTop = savedScroll.current;
      notesBtnRef.current?.focus({ preventScroll: true });
    }
  }, [level, direction]);

  function openNotes() {
    savedScroll.current = bodyRef.current?.scrollTop ?? 0;
    setDirection("forward");
    setLevel("notes");
  }

  function backToMain() {
    setDirection("back");
    setLevel("main");
  }

  const levelClass =
    direction === "forward"
      ? "card-level card-level-forward"
      : direction === "back"
        ? "card-level card-level-back"
        : "card-level";

  // Nothing else is known about what the person typed.
  if (isManual(code)) {
    return (
      <Sheet
        title={name}
        subtitle={`${subject?.hours == null ? "carga não informada" : hours}${kind}`}
        onClose={onClose}
        notice={notice}
      >
        <p>Adicionada por você. Some quando você fechar o site. Confira com o colegiado se conta para o seu curso.</p>
        {topControls}
        {bottomControls}
      </Sheet>
    );
  }

  return (
    <Sheet title={name} subtitle={`${code} · ${hours}${kind}`} onClose={onClose} notice={notice} bodyRef={bodyRef}>
      {level === "main" ? (
        <div key="main" className={levelClass}>
          {!subject ? <p>Esta matéria não está no catálogo atual.</p> : !entry && (
            <p>
              {generalCore
                ? `Matéria fora do seu percurso. Aqui ela entra como ${generalCore}. Confira com o colegiado se conta.`
                : "Fora deste curso."}
            </p>
          )}
          {topControls}

          <section className="card-section" aria-label="Bloqueios">
            <h3>Bloqueios</h3>
            <dl>
              <dt>Pré-requisitos</dt>
              <dd>
                {prerequisites === null ? (
                  <Warning>Pré-requisitos não publicados. Confira no SIGA.</Warning>
                ) : prerequisites.length === 0 ? (
                  "Nenhum"
                ) : (
                  <LockList items={prerequisites} />
                )}
              </dd>

              <dt>Ela libera</dt>
              <dd>
                {unlocks.length > 0 ? (
                  <>
                    <LockList items={unlocks} />
                    {someUnpublished && (
                      <small>Pode haver outras: há matérias com pré-requisito não publicado.</small>
                    )}
                  </>
                ) : someUnpublished ? (
                  "Nenhum pré-requisito publicado cita esta matéria. Há matérias sem essa informação."
                ) : (
                  "Nenhuma matéria deste percurso pede esta como pré-requisito."
                )}
              </dd>
            </dl>
          </section>

          <dl className="card-facts">
            {groupName && (
              <>
                <dt>Grupo</dt>
                <dd>{groupName}</dd>
              </>
            )}
            <dt>Última oferta encontrada</dt>
            <dd>{subject ? offersText(catalog, code, subject) : "Sem informação."}</dd>
            <dt>Ementa</dt>
            <dd>
              <span className="card-syllabus">{subject?.syllabus ?? "Não publicada."}</span>
              <SyllabusLink catalog={catalog} source={subject?.syllabusSource} />
            </dd>
          </dl>

          <div className="card-deep-wrap">
            <button ref={notesBtnRef} type="button" className="secondary card-deep-btn" onClick={openNotes}>
              <span>Notas e cursos</span>
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>

          {bottomControls}
        </div>
      ) : (
        <div key="notes" className={levelClass}>
          <button ref={backBtnRef} type="button" className="secondary card-back-btn" onClick={backToMain}>
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M15 5l-7 7 7 7" />
            </svg>
            <span>Voltar</span>
          </button>

          <section className="card-section" aria-label="Notas por área">
            <h3>Notas por área</h3>
            <p className="card-note">
              Nota de 0 a 10 do quanto esta matéria combina com cada área. A nota é por área, não por curso.
            </p>
            <AreaScores
              code={code}
              subject={subject}
              fitData={fitData}
              profilesList={profilesList}
              userAreaSet={userAreaSet}
            />
          </section>

          <section className="card-section" aria-label="Papel em cada curso">
            <h3>Papel em cada curso</h3>
            <p className="card-note">Na versão atual do currículo de cada curso.</p>
            <ul className="card-courses">
              {courseRoles.map(({ courseName, versionId, entries }) => (
                <li key={courseName} className="card-course">
                  <div className="card-course-head">
                    <strong>{courseName}</strong>
                    <span className="card-course-ver">currículo {versionId}</span>
                  </div>
                  {entries.length === 1 ? (
                    <span className="card-course-role">{entries[0]!.role}</span>
                  ) : (
                    <ul className="card-course-pathways">
                      {entries.map(({ role, pathways }) => (
                        <li key={role}>
                          <span className="card-course-role">{role}</span>
                          <span className="card-course-where"> — {pathways.join(", ")}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </Sheet>
  );
}

function LockList({ items }: { items: LockItem[] }) {
  const [expanded, setExpanded] = useState(false);
  const overflow = items.length > LOCK_PREVIEW;
  const shown = overflow && !expanded ? items.slice(0, LOCK_PREVIEW) : items;
  const hidden = items.length - LOCK_PREVIEW;

  return (
    <>
      <ul className="card-locks">
        {shown.map((item) => (
          <li key={item.code}>
            <span className="card-code">{item.code}</span>{" "}
            <span className="card-lock-name">{item.name}</span>
            {item.required && <span className="card-tag">obrigatória</span>}
            {item.done && <span className="card-done">✓ cursada</span>}
          </li>
        ))}
      </ul>
      {overflow && (
        <button
          type="button"
          className="secondary card-expand"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Mostrar menos" : `Mostrar mais ${hidden} ${hidden === 1 ? "matéria" : "matérias"}`}
        </button>
      )}
    </>
  );
}

function AreaScores({
  code,
  subject,
  fitData,
  profilesList,
  userAreaSet,
}: {
  code: string;
  subject: Subject | undefined;
  fitData: Fit;
  profilesList: Profile[];
  userAreaSet: Set<string>;
}) {
  if (!subject) {
    return <p>Esta matéria não está no catálogo atual, então não há notas para mostrar.</p>;
  }

  if (subject.isTopic) {
    const terms = Object.keys(subject.topicTitles ?? {}).sort();
    const latestTerm = terms.at(-1);
    const rawTitles = latestTerm ? (subject.topicTitles?.[latestTerm] ?? []) : [];
    if (!latestTerm || rawTitles.length === 0) {
      return <p>Esta matéria é de Tópicos e não tem temas publicados no semestre mais recente.</p>;
    }
    const topicRows = rawTitles.map((raw) => {
      const label = themes([raw], [])[0] ?? readableName(raw);
      const entry = Object.hasOwn(fitData.topics, raw) ? fitData.topics[raw] : undefined;
      return { raw, label, entry };
    });
    const unreviewed = topicRows.some(({ entry }) => entry?.reviewed === false);

    return (
      <>
        {unreviewed && <Warning>Estas notas ainda não foram conferidas por alguém do curso.</Warning>}
        <p className="card-topic-term">Temas do semestre {latestTerm}</p>
        <div className="card-topics">
          {topicRows.map(({ raw, label, entry }) => (
            <div key={raw} className="card-topic">
              <h4>{label}</h4>
              {entry === undefined ? (
                <p className="card-note">As notas por área deste tema ainda não foram publicadas.</p>
              ) : entry === null ? (
                <p className="card-note">Este tema não recebe nota por área.</p>
              ) : (
                <ScoreBars entry={entry} profilesList={profilesList} userAreaSet={userAreaSet} />
              )}
            </div>
          ))}
        </div>
      </>
    );
  }

  if (!Object.hasOwn(fitData.subjects, code)) {
    return <p>As notas por área desta matéria ainda não foram publicadas.</p>;
  }

  const entry = fitData.subjects[code];
  if (entry === null) {
    return <p>Esta atividade não tem assunto próprio, por isso não recebe nota por área.</p>;
  }

  return (
    <>
      {entry.reviewed === false && (
        <Warning>Estas notas ainda não foram conferidas por alguém do curso.</Warning>
      )}
      <ScoreBars entry={entry} profilesList={profilesList} userAreaSet={userAreaSet} />
    </>
  );
}

function ScoreBars({
  entry,
  profilesList,
  userAreaSet,
}: {
  entry: FitEntry;
  profilesList: Profile[];
  userAreaSet: Set<string>;
}) {
  const rows = profilesList
    .map((profile, index) => ({
      id: profile.id,
      name: profile.name,
      score: Object.hasOwn(entry.scores, profile.id) ? entry.scores[profile.id]! : 0,
      mine: userAreaSet.has(profile.id),
      index,
    }))
    .sort((a, b) => b.score - a.score || a.index - b.index);

  return (
    <ul className="card-scores">
      {rows.map(({ id, name, score, mine }) => (
        <li key={id} className={mine ? "card-score card-score-mine" : "card-score"}>
          <div className="card-score-head">
            <span className="card-score-name">
              {name}
              {mine && <span className="card-mine-badge">Sua área</span>}
            </span>
            <span className="card-score-num" data-number>
              {score}/10
            </span>
          </div>
          <div className="card-score-track" aria-hidden="true">
            <div className="card-score-fill" style={{ width: `${Math.max(0, Math.min(10, score)) * 10}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function roleInCourse(course: Course, code: string) {
  const version = course.versions.find(({ current }) => current) ?? course.versions[0]!;
  const byRole = new Map<string, string[]>();
  for (const pathway of version.pathways) {
    const entry = Object.hasOwn(pathway.subjects, code) ? pathway.subjects[code] : undefined;
    const role = !entry
      ? "Fora do currículo"
      : entry.period !== null
        ? `Obrigatória do ${entry.period}º período`
        : "Optativa";
    const list = byRole.get(role) ?? [];
    list.push(readableName(pathway.name));
    byRole.set(role, list);
  }
  return {
    courseName: course.name,
    versionId: version.id,
    entries: [...byRole.entries()].map(([role, pathways]) => ({ role, pathways })),
  };
}

/** The offers that we have are only of the DCC: for the others, nothing is said about not being offered. */
function offersText({ offerTerms }: Catalog, code: string, subject: Subject) {
  const sorted = [...subject.offers].sort();
  const last = sorted.at(-1);
  if (last) {
    if (sorted.length === 1) return last;
    return `${last} (${sorted.length} ofertas de ${sorted[0]} a ${last})`;
  }
  if (!code.startsWith("DCC")) return "Sem informação. As ofertas que temos são só do DCC.";
  return `Não apareceu nas ofertas do DCC de ${offerTerms[0]} a ${offerTerms.at(-1)}.`;
}

/** Only an address that the catalog has. */
function SyllabusLink({ catalog, source }: { catalog: Catalog; source: string | undefined }) {
  if (!source || !Object.hasOwn(catalog.sources, source)) return null;
  return (
    <a href={catalog.sources[source]} target="_blank" rel="noopener">
      Abrir o documento com a ementa
    </a>
  );
}
