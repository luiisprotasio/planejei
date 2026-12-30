import { useRef, useState, type ReactNode, type SubmitEvent } from "react";
import { flushSync } from "react-dom";
import type { Catalog, Profile } from "../../../shared/types.ts";
import { CORE, INTENDED, type Intended } from "../plan/core.ts";
import { intendedName } from "../plan/IntendedCourse.tsx";
import type { Answers, Chosen } from "./answers.ts";
import { Curriculum, gridName } from "./Curriculum.tsx";

const PERIODS = [1, 2, 3, 4, 5, 6, 7];
const LAST_PERIOD = 30;
const AREAS = 2;

function Title({ children }: { children: ReactNode }) {
  return (
    <h1 className="start-title" tabIndex={-1}>
      {children}
    </h1>
  );
}

type OptionProps = { selected: boolean; onPick(): void; children: ReactNode };

function Option({ selected, onPick, children }: OptionProps) {
  return (
    <button
      type="button"
      className="start-option"
      aria-pressed={selected}
      onClick={onPick}
    >
      {children}
    </button>
  );
}

function Check() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="M5 12.5l4.5 4.5L19 7" />
    </svg>
  );
}

function Back({ onBack }: { onBack(): void }) {
  return (
    <button type="button" className="start-back" onClick={onBack}>
      Voltar
    </button>
  );
}

type CourseProps = {
  catalog: Catalog;
  value: string | undefined;
  onAnswer(id: string): void;
  onOpenImport?(): void;
};

export function CourseQuestion({ catalog, value, onAnswer, onOpenImport }: CourseProps) {
  return (
    <>
      <Title>Qual é o seu curso?</Title>
      <div className="start-list">
        {catalog.courses.map(({ id, name }) => (
          <Option key={id} selected={id === value} onPick={() => onAnswer(id)}>
            {name}
            <Check />
          </Option>
        ))}
      </div>
      {onOpenImport && (
        <div className="start-import">
          <button type="button" className="secondary" onClick={onOpenImport}>
            Já tenho um plano salvo: importar CSV
          </button>
        </div>
      )}
      <div className="start-actions">
        <a className="start-back" href="#/">
          Voltar
        </a>
      </div>
    </>
  );
}

type IntendedProps = {
  catalog: Catalog;
  value: string | undefined;
  onAnswer(id: Intended): void;
  onBack(): void;
};

export function IntendedQuestion({ catalog, value, onAnswer, onBack }: IntendedProps) {
  // The way out comes last.
  const options = [...INTENDED.filter((id) => id !== CORE), CORE] as const;
  return (
    <>
      <Title>Já sabe qual curso quer seguir?</Title>
      <p className="start-hint">Dá para mudar depois.</p>
      <div className="start-list">
        {options.map((id) => (
          <Option key={id} selected={id === value} onPick={() => onAnswer(id)}>
            {id === CORE ? "Ainda não sei" : intendedName(catalog, id)}
            <Check />
          </Option>
        ))}
      </div>
      <div className="start-actions">
        <Back onBack={onBack} />
      </div>
    </>
  );
}

type PeriodProps = { value: number | null; onAnswer(period: number): void; onBack(): void };

export function PeriodQuestion({ value, onAnswer, onBack }: PeriodProps) {
  const isOther = value !== null && !PERIODS.includes(value);
  const [other, setOther] = useState(isOther);
  const [text, setText] = useState(isOther ? String(value) : "");
  const [invalid, setInvalid] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  function submit(event: SubmitEvent) {
    event.preventDefault();
    const period = /^\d+$/.test(text.trim()) ? Number(text) : 0;
    if (period >= 1 && period <= LAST_PERIOD) return onAnswer(period);
    setInvalid(true);
    input.current?.focus();
  }

  return (
    <>
      <Title>Em que período você está?</Title>
      <div className="start-numbers">
        {PERIODS.map((period) => (
          <Option
            key={period}
            selected={!other && period === value}
            onPick={() => {
              setOther(false);
              onAnswer(period);
            }}
          >
            {period}º
          </Option>
        ))}
        <Option
          selected={other}
          onPick={() => {
            flushSync(() => setOther(true));
            input.current?.focus();
          }}
        >
          Outro
        </Option>
      </div>
      {other && (
        <form className="start-other field" noValidate onSubmit={submit}>
          <label htmlFor="start-period">Qual?</label>
          <div>
            {/* Not type="number", which hides from the site what is not a number. */}
            <input
              ref={input}
              id="start-period"
              inputMode="numeric"
              autoComplete="off"
              value={text}
              aria-invalid={invalid || undefined}
              aria-describedby={invalid ? "start-period-error" : undefined}
              onChange={(event) => {
                setText(event.target.value);
                setInvalid(false);
              }}
            />
            <button type="submit" className="primary pop">
              Continuar
            </button>
          </div>
          {invalid && (
            <p id="start-period-error" className="field-error" role="alert">
              Digite um número inteiro de 1 a {LAST_PERIOD}.
            </p>
          )}
        </form>
      )}
      <div className="start-actions">
        <Back onBack={onBack} />
      </div>
    </>
  );
}

type AreasProps = {
  catalog: Catalog;
  profiles: Profile[];
  answers: Answers;
  onAreasChange(ids: string[]): void;
  onCurriculumChange(chosen: Chosen): void;
  onAnswer(): void;
  onBack(): void;
};

export function AreasQuestion(props: AreasProps) {
  const { catalog, profiles, answers, onAreasChange, onCurriculumChange, onAnswer, onBack } = props;
  const value = answers.profiles;
  const chosen = answers.chosen!;

  function toggle(id: string) {
    // A third one takes the place of the first.
    onAreasChange(value.includes(id) ? value.filter((other) => other !== id) : [...value, id].slice(-AREAS));
  }

  return (
    <>
      <Title>Que áreas você quer seguir?</Title>
      <p className="start-hint">Escolha até duas. Elas mudam as sugestões.</p>
      <div className="start-list">
        {profiles.map(({ id, name }) => (
          <Option key={id} selected={value.includes(id)} onPick={() => toggle(id)}>
            {name}
            <Check />
          </Option>
        ))}
        {/* No area is an answer too, and it is the one until the person picks some. */}
        <Option selected={value.length === 0} onPick={() => onAreasChange([])}>
          Ainda não sei minha área
          <Check />
        </Option>
      </div>
      {/* The common core has no electives to suggest. */}
      {value.length === 0 && chosen.course !== CORE && (
        <p className="start-hint">Vou sugerir primeiro as matérias básicas e gerais.</p>
      )}
      {/* The others see it in the review. */}
      {answers.period === 1 && (
        <>
          <p className="start-grid-name">Vou montar o plano com a grade {gridName(catalog, chosen)}.</p>
          <Curriculum catalog={catalog} chosen={chosen} onChange={onCurriculumChange} />
        </>
      )}
      <div className="start-actions">
        <button type="button" className="primary" onClick={onAnswer}>
          Continuar
        </button>
        <Back onBack={onBack} />
      </div>
    </>
  );
}
