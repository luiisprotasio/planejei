import { useEffect, useRef, useState } from "react";
import type { Plan } from "../../../shared/types.ts";

/** In milliseconds: at least six seconds to think it over. */
const SHOWN = 8000;

export type Note = {
  id: number;
  text: string;
  visible: boolean;
  /** The whole plan of before. Without it there is nothing to undo. */
  before?: Plan;
  /** Where the focus goes after undoing. */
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
  const shown = note.visible;

  useEffect(() => {
    if (!note.visible) return;
    let timer = setTimeout(leave, SHOWN);
    // Stays while the pointer or the keyboard is on it.
    function leave() {
      if (box.current && held(box.current)) timer = setTimeout(leave, SHOWN);
      else onExpire?.(note);
    }
    return () => clearTimeout(timer);
  }, [note, onExpire]);

  return (
    <div ref={box} className={shown ? "undo" : "undo undo-quiet"}>
      <p aria-live="polite" data-announcer>
        {/* A new key makes the same text be read again. */}
        <span key={note.id}>{note.text}</span>
      </p>
      {shown && note.before && (
        <button type="button" onClick={() => onUndo(note)}>
          Desfazer
        </button>
      )}
    </div>
  );
}

function held(element: Element) {
  try {
    return element.matches(":hover") || element.querySelector(":focus-visible") !== null;
  } catch {
    return false;
  }
}
