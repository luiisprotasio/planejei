import { useId, useLayoutEffect, useRef, type JSX, type ReactNode, type RefObject } from "react";
import "./sheets.css";

type Props = {
  title: string;
  subtitle: string;
  onClose(): void;
  /** Stays at the bottom: what is outside a modal window cannot be reached. */
  notice?: ReactNode;
  bodyRef?: RefObject<HTMLDivElement | null>;
  children: ReactNode;
};

/** A modal window that is open while it is in the page. */
export function Sheet({ title, subtitle, onClose, notice, bodyRef, children }: Props): JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const pressedOutside = useRef(false);
  const titleId = useId();

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    // The browser would pick the box that scrolls, where Enter does nothing.
    close.current!.focus();
    // Closing before leaving the page gives the focus back to what opened it.
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // The browser may close on a second Escape without asking.
      onClose={(event) => {
        if (!event.currentTarget.open) onClose();
      }}
      // The dialog has no padding, so only the backdrop has it as the target.
      onPointerDown={(event) => {
        pressedOutside.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (pressedOutside.current && event.target === event.currentTarget) onClose();
        pressedOutside.current = false;
      }}
    >
      <div ref={bodyRef} className="sheet-body">
        <div className="sheet-head">
          <h2 id={titleId}>{title}</h2>
          <button ref={close} type="button" className="sheet-close" aria-label="Fechar" onClick={onClose}>
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <p className="sheet-subtitle">{subtitle}</p>
        {children}
        {notice && <div className="sheet-notice">{notice}</div>}
      </div>
    </dialog>
  );
}
