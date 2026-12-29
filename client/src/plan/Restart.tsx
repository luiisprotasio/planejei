import { useRef } from "react";

type Props = { hasPlan: boolean; onConfirm(): void };

/** Stays in the page without a plan, so the dialog can fade out after erasing it. */
export function Restart({ hasPlan, onConfirm }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);

  return (
    <>
      {hasPlan && (
        <button type="button" className="secondary" onClick={() => dialog.current?.showModal()}>
          Recomeçar
        </button>
      )}
      <dialog ref={dialog} className="dialog" aria-labelledby="restart-title" aria-describedby="restart-text">
        <h2 id="restart-title">Apagar este plano?</h2>
        <p id="restart-text">
          Para trocar de curso, currículo ou percurso, é preciso começar outro plano. As matérias cursadas e os
          semestres deste serão apagados, e não dá para desfazer.
        </p>
        <div className="dialog-actions">
          <button type="button" className="secondary" onClick={() => dialog.current?.close()}>
            Manter meu plano
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => {
              dialog.current?.close();
              onConfirm();
            }}
          >
            Apagar e recomeçar
          </button>
        </div>
      </dialog>
    </>
  );
}
