import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Plan } from "../../../shared/types.ts";

const MIN_MS = 3000;
const MAX_MS = 10000;
/** With "Desfazer", at least eight seconds to think it over. */
const UNDO_MIN_MS = 8000;
const EXIT_MS = 320;

export function durationOf(text: string, hasUndo: boolean) {
  const byLength = Math.min(MAX_MS, Math.max(MIN_MS, 2000 + text.length * 60));
  return hasUndo ? Math.max(UNDO_MIN_MS, byLength) : byLength;
}

export type Note = {
  id: number;
  text: string;
  visible: boolean;
  /** The whole plan of before. Without it there is nothing to undo. */
  before?: Plan;
  /** Where the focus goes after undoing or closing. */
  focus?: { column: number; code?: string } | "course";
};

/** Only the last change can be undone. */
export function useUndoNote() {
  const [note, setNote] = useState<Note>({ id: 0, text: "", visible: false });
  return {
    note,
    say(text: string, before?: Plan, focus?: Note["focus"]) {
      setNote(({ id }) => ({ id: id + 1, text, visible: true, before, focus }));
    },
    dismiss() {
      setNote(({ id }) => ({ id, text: "", visible: false }));
    },
    expire(expiredId: number) {
      setNote((current) =>
        current.id === expiredId ? { ...current, visible: false, before: undefined } : current,
      );
    },
  };
}

export function Undo({
  note,
  onUndo,
  onExpire,
}: {
  note: Note;
  onUndo(note: Note): void;
  onExpire?(note: Note): void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const remaining = useRef(0);
  const startedAt = useRef(0);
  const hovered = useRef(false);
  const focused = useRef(false);
  const wasVisible = useRef(false);
  const hadUndo = useRef(false);
  const lastDuration = useRef(MIN_MS);
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  const [paused, setPaused] = useState(false);
  const [leaving, setLeaving] = useState<{ hasUndo: boolean; duration: number } | null>(null);
  const total = durationOf(note.text, Boolean(note.before));

  function clear() {
    if (timer.current !== undefined) {
      clearTimeout(timer.current);
      timer.current = undefined;
    }
  }

  function start(ms: number) {
    clear();
    if (ms <= 0) {
      onExpireRef.current?.(note);
      return;
    }
    startedAt.current = Date.now();
    timer.current = setTimeout(() => {
      timer.current = undefined;
      remaining.current = 0;
      onExpireRef.current?.(note);
    }, ms);
  }

  function pause() {
    if (timer.current !== undefined) {
      remaining.current = Math.max(0, remaining.current - (Date.now() - startedAt.current));
      clear();
    }
    setPaused(true);
  }

  function resume() {
    if (!note.visible || hovered.current || focused.current) return;
    setPaused(false);
    start(remaining.current);
  }

  // Starts/clears leaving before paint so the box never shrinks for a frame on exit.
  useLayoutEffect(() => {
    if (note.visible) {
      wasVisible.current = true;
      hadUndo.current = Boolean(note.before);
      lastDuration.current = total;
      setLeaving(null);
      return;
    }
    if (wasVisible.current && note.text) {
      wasVisible.current = false;
      setLeaving({ hasUndo: hadUndo.current, duration: lastDuration.current });
      const leaveTimer = setTimeout(() => setLeaving(null), EXIT_MS);
      return () => clearTimeout(leaveTimer);
    }
    wasVisible.current = false;
    setLeaving(null);
  }, [note.id, note.visible, note.text, note.before, total]);

  useEffect(() => {
    if (note.visible) {
      remaining.current = total;
      hovered.current = isHovered(box.current);
      focused.current = hasFocusVisible(box.current);
      if (hovered.current || focused.current) {
        setPaused(true);
        clear();
      } else {
        setPaused(false);
        start(total);
      }
      return clear;
    }

    clear();
    setPaused(false);
    hovered.current = false;
    focused.current = false;
  }, [note.id, note.visible, total]);

  const isLeaving = !note.visible && (leaving !== null || (wasVisible.current && Boolean(note.text)));
  const shown = note.visible || isLeaving;
  const showUndo = note.visible ? Boolean(note.before) : (leaving?.hasUndo ?? hadUndo.current);
  const barDuration = note.visible ? total : (leaving?.duration ?? lastDuration.current);

  const className = note.visible
    ? paused
      ? "undo undo-paused"
      : "undo"
    : isLeaving
      ? "undo undo-leaving"
      : "undo undo-quiet";

  return (
    <div
      ref={box}
      className={className}
      onPointerEnter={(event) => {
        if (!note.visible || event.pointerType === "touch") return;
        hovered.current = true;
        pause();
      }}
      onPointerLeave={(event) => {
        if (!note.visible || event.pointerType === "touch") return;
        hovered.current = false;
        resume();
      }}
      onFocus={() => {
        if (!note.visible || !hasFocusVisible(box.current)) return;
        focused.current = true;
        pause();
      }}
      onBlur={(event) => {
        if (!note.visible || box.current?.contains(event.relatedTarget as Node | null)) return;
        focused.current = false;
        resume();
      }}
    >
      <p aria-live="polite" data-announcer>
        {/* A new key makes the same text be read again. */}
        <span key={note.id}>{note.text}</span>
      </p>
      {shown && (
        <div
          className="undo-actions"
          inert={isLeaving}
          aria-hidden={isLeaving || undefined}
        >
          {showUndo && (
            <button
              type="button"
              className="undo-action"
              tabIndex={isLeaving ? -1 : undefined}
              onClick={() => {
                if (note.visible) onUndo(note);
              }}
            >
              Desfazer
            </button>
          )}
          <button
            type="button"
            className="undo-close"
            aria-label="Fechar aviso"
            tabIndex={isLeaving ? -1 : undefined}
            onClick={() => {
              if (note.visible) onExpire?.(note);
            }}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      )}
      {shown && (
        <span
          key={note.id}
          className="undo-bar"
          style={{ animationDuration: `${barDuration}ms` }}
          aria-hidden="true"
        />
      )}
    </div>
  );
}

function isHovered(element: Element | null) {
  try {
    return element?.matches(":hover") ?? false;
  } catch {
    return false;
  }
}

function hasFocusVisible(element: Element | null) {
  try {
    return element?.querySelector(":focus-visible") !== null;
  } catch {
    return false;
  }
}
