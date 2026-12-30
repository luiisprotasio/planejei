import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Plan } from "../../../shared/types.ts";

const MIN_MS = 3000;
const MAX_MS = 10000;
/** With "Desfazer", at least eight seconds to think it over. */
const UNDO_MIN_MS = 8000;
/** Ignore accidental pointer taps on "Desfazer" right as it appears. */
const UNDO_GUARD_MS = 300;
const EXIT_MS = 320;
/** The same width as the phone layout of board.css. */
const NARROW = "(max-width: 600px)";
/** As the padding of .toast-gap. */
const GAP = 8;

export function durationOf(text: string, hasUndo: boolean) {
  const byLength = Math.min(MAX_MS, Math.max(MIN_MS, 2000 + text.length * 60));
  return hasUndo ? Math.max(UNDO_MIN_MS, byLength) : byLength;
}

/** The time of one notice. It is kept outside the card, which leaves the page while a window covers it. */
export type Clock = { round: number; total: number; remaining: number; runningSince: number | null };

export type Note = {
  id: number;
  text: string;
  /** The whole plan of before. Without it there is nothing to undo. */
  before?: Plan;
  /** Where the focus goes after undoing or closing. */
  focus?: { column: number; code?: string; handle?: boolean } | "course" | "period";
  clock: Clock;
};

/** `notes` goes from the oldest to the newest. `heard` is what the screen reader gets, and counts the ids. */
export type Stack = { notes: Note[]; heard: { id: number; text: string } };

export const emptyStack: Stack = { notes: [], heard: { id: 0, text: "" } };

const newClock = (round: number, text: string, hasUndo: boolean): Clock => {
  const total = durationOf(text, hasUndo);
  return { round, total, remaining: total, runningSince: null };
};

/** The changes are undone from the newest back, so only the newest one has the button. */
export function undoableId(notes: Note[]) {
  return notes.findLast((note) => note.before)?.id;
}

export function pushed(
  { notes, heard }: Stack,
  text: string,
  before: Plan | undefined,
  focus: Note["focus"],
  max: number,
): Stack {
  const id = heard.id + 1;
  const last = notes.at(-1);
  const clock = newClock(id, text, Boolean(before));
  // The same phrase again renews the notice. Its plan of before is the older one, which goes back before both.
  const renews = last !== undefined && last.text === text && Boolean(last.before) === Boolean(before);
  const next = renews
    ? [...notes.slice(0, -1), { ...last, focus, clock }]
    : [...notes, { id, text, before, focus, clock }];
  return { notes: next.slice(-max), heard: { id, text } };
}

/** It ran out of time or was closed: its change stays, so the older ones can no longer go back past it. */
export function left(stack: Stack, id: number): Stack {
  const index = stack.notes.findIndex((note) => note.id === id);
  if (index < 0) return stack;
  const changed = Boolean(stack.notes[index]!.before);
  const notes = stack.notes.flatMap((note, at) => {
    if (at === index) return [];
    return changed && at < index ? [{ ...note, before: undefined }] : [note];
  });
  return { ...stack, notes };
}

export function undone(stack: Stack, id: number): Stack {
  if (id !== undoableId(stack.notes)) return stack;
  const heard = { id: stack.heard.id + 1, text: "Desfeito." };
  const rest = stack.notes.filter((note) => note.id !== id);
  const next = undoableId(rest);
  const notes = rest.map((note) => (note.id === next ? { ...note, clock: newClock(heard.id, note.text, true) } : note));
  // With nothing else on the screen, it also says so to the eyes.
  if (notes.length === 0) notes.push({ ...heard, clock: newClock(heard.id, heard.text, false) });
  return { notes, heard };
}

const narrowScreen = () => matchMedia(NARROW).matches;
const maxNotes = () => (narrowScreen() ? 2 : 3);

function watchWidth(listener: () => void) {
  const query = matchMedia(NARROW);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

export function useUndoNote() {
  const [stack, setStack] = useState(emptyStack);
  const narrow = useSyncExternalStore(watchWidth, narrowScreen);

  // Who left because of the width does not come back when it grows again.
  useLayoutEffect(() => {
    setStack((now) => (now.notes.length > maxNotes() ? { ...now, notes: now.notes.slice(-maxNotes()) } : now));
  }, [narrow]);

  return {
    stack,
    say(text: string, before?: Plan, focus?: Note["focus"]) {
      setStack((now) => pushed(now, text, before, focus, maxNotes()));
    },
    leave(id: number) {
      setStack((now) => left(now, id));
    },
    undone(id: number) {
      setStack((now) => undone(now, id));
    },
    /** Empties only what is read aloud, so that closing a window does not read it again. */
    hush() {
      setStack((now) => ({ ...now, heard: { ...now.heard, text: "" } }));
    },
  };
}

const NONE: Note[] = [];

/** Who left the stack stays in the page for the time of its exit. */
function useLeaving(notes: Note[]) {
  const [state, setState] = useState({ notes, gone: NONE });
  let { gone } = state;
  if (state.notes !== notes) {
    const here = new Set(notes.map(({ id }) => id));
    gone = notes === NONE ? NONE : [...state.notes, ...state.gone].filter(({ id }) => !here.has(id));
    setState({ notes, gone });
  }
  useEffect(() => {
    if (gone.length === 0) return;
    const timer = setTimeout(() => setState((now) => ({ ...now, gone: NONE })), EXIT_MS);
    return () => clearTimeout(timer);
  }, [gone]);
  // The ids only grow, so sorting by them keeps each one in its place.
  return [...notes.map((note) => ({ note, leaving: false })), ...gone.map((note) => ({ note, leaving: true }))].sort(
    (first, second) => first.note.id - second.note.id,
  );
}

/** The stack of notices. A `quiet` one is behind a modal window: it shows nothing and reads nothing. */
export function Undo({
  stack,
  quiet = false,
  onUndo,
  onExpire,
}: {
  stack: Stack;
  quiet?: boolean;
  onUndo(note: Note, byKeyboard: boolean): void;
  onExpire(note: Note, reason: "timeout" | "close"): void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(() => document.hidden);
  const shown = useLeaving(quiet ? NONE : stack.notes);
  const undoable = undoableId(stack.notes);

  useEffect(() => {
    const visibility = () => setHidden(document.hidden);
    visibility();
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, []);

  // A notice may arrive under a still mouse, or take the focused button away with it, without any event.
  const ids = quiet ? "" : stack.notes.map(({ id }) => id).join();
  useLayoutEffect(() => {
    // After a touch the browser keeps :hover until the next one, and the time would never run.
    setHovered(matchMedia("(hover: hover)").matches && matches(box.current, ":hover"));
    setFocused(hasFocusVisible(box.current));
  }, [ids]);

  // At most a third of the screen: the older ones that do not fit stay out of sight, with their time running.
  const fit = useCallback(() => {
    const slots = [...(box.current?.querySelectorAll<HTMLElement>(".toast-slot:not(.leaving)") ?? [])].reverse();
    let used = 0;
    slots.forEach((slot, index) => {
      used += (slot.querySelector<HTMLElement>(".undo")?.offsetHeight ?? 0) + GAP;
      slot.toggleAttribute("data-crowded", index > 0 && used > window.innerHeight / 3);
    });
  }, []);
  useLayoutEffect(fit);
  // A window shows its cards only after this first measure, and larger text changes their height.
  // The cards are watched, not the box: setting a card aside does not change its size.
  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(fit);
    box.current?.querySelectorAll(".undo").forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  });
  useEffect(() => {
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [fit]);

  return (
    <div
      ref={box}
      className="toasts"
      onPointerEnter={(event) => {
        if (event.pointerType !== "touch") setHovered(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== "touch") setHovered(false);
      }}
      onFocus={() => {
        if (hasFocusVisible(box.current)) setFocused(true);
      }}
      onBlur={(event) => {
        if (!box.current?.contains(event.relatedTarget as Node | null)) setFocused(false);
      }}
    >
      {/* Only this is read, so a new notice does not repeat the whole stack. */}
      <p className="toasts-said" aria-live="polite" data-announcer>
        {/* A new key makes the same text be read again. */}
        {!quiet && <span key={stack.heard.id}>{stack.heard.text}</span>}
      </p>
      {shown.map(({ note, leaving }) => (
        <div key={note.id} className={leaving ? "toast-slot leaving" : "toast-slot"}>
          <div className="toast-gap">
            <Card
              note={note}
              leaving={leaving}
              undoable={note.id === undoable}
              held={hovered || focused || hidden}
              onUndo={onUndo}
              onExpire={onExpire}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function liveRemaining({ remaining, runningSince }: Clock) {
  return runningSince === null ? remaining : Math.max(0, remaining - (Date.now() - runningSince));
}

function Card({
  note,
  leaving,
  undoable,
  held,
  onUndo,
  onExpire,
}: {
  note: Note;
  leaving: boolean;
  undoable: boolean;
  held: boolean;
  onUndo(note: Note, byKeyboard: boolean): void;
  onExpire(note: Note, reason: "timeout" | "close"): void;
}) {
  const { clock } = note;
  const textId = useId();
  // With large text the notice is cut and scrolls: then it is a tab stop, so the keyboard can read the rest.
  const text = useRef<HTMLParagraphElement>(null);
  const [scrolls, setScrolls] = useState(false);
  useLayoutEffect(() => {
    const measure = () => setScrolls(text.current!.scrollHeight > text.current!.clientHeight + 1);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [note.text]);
  const latest = useRef({ note, onExpire });
  latest.current = { note, onExpire };

  // On the way out it keeps the button that it had.
  const had = useRef(undoable);
  if (!leaving) had.current = undoable;
  const showUndo = had.current;

  // The bar starts where the time is. Latched, so that a running bar does not jump on a re-render.
  const start = () => ({ clock, delay: clock.total - liveRemaining(clock) });
  const [bar, setBar] = useState(start);
  if (bar.clock !== clock) setBar(start());

  useEffect(() => {
    if (leaving || held) return;
    clock.runningSince = Date.now();
    const timer = setTimeout(() => latest.current.onExpire(latest.current.note, "timeout"), clock.remaining);
    return () => {
      clearTimeout(timer);
      clock.remaining = liveRemaining(clock);
      clock.runningSince = null;
    };
  }, [clock, leaving, held]);

  const shownAt = useRef(0);
  useLayoutEffect(() => {
    if (showUndo) shownAt.current = Date.now();
  }, [showUndo, clock]);

  return (
    <div className={leaving ? "undo undo-leaving" : held ? "undo undo-paused" : "undo"} data-note={note.id}>
      <p ref={text} id={textId} tabIndex={scrolls && !leaving ? 0 : undefined}>
        {note.text}
      </p>
      <div className="undo-actions" inert={leaving} aria-hidden={leaving || undefined}>
        {showUndo && (
          <button
            type="button"
            className="undo-action pop"
            aria-describedby={textId}
            tabIndex={leaving ? -1 : undefined}
            // A held key would undo one change after another.
            onKeyDown={(event) => {
              if (event.repeat && event.key === "Enter") event.preventDefault();
            }}
            onClick={(event) => {
              if (leaving) return;
              const byKeyboard = event.detail === 0;
              if (!byKeyboard && Date.now() - shownAt.current < UNDO_GUARD_MS) return;
              onUndo(note, byKeyboard);
            }}
          >
            Desfazer
          </button>
        )}
        <button
          type="button"
          className="undo-close pop"
          style={showUndo ? { ["--pop-delay" as string]: "35ms" } : undefined}
          aria-label="Fechar aviso"
          tabIndex={leaving ? -1 : undefined}
          onClick={() => {
            if (!leaving) onExpire(note, "close");
          }}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <span
        key={clock.round}
        className="undo-bar"
        style={{
          animationDuration: `${clock.total}ms`,
          animationDelay: bar.delay > 0 ? `-${bar.delay}ms` : undefined,
        }}
        aria-hidden="true"
      />
    </div>
  );
}

function matches(element: Element | null, selector: string) {
  try {
    return element?.matches(selector) ?? false;
  } catch {
    return false;
  }
}

function hasFocusVisible(element: Element | null) {
  try {
    return Boolean(element?.querySelector(":focus-visible"));
  } catch {
    return false;
  }
}
