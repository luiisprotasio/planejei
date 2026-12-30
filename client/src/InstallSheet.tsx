import type { ReactNode } from "react";
import { Sheet } from "./board/Sheet.tsx";
import type { Way } from "./install.ts";

type Props = { way: Way; hasPlan: boolean; onInstall(): void; onClose(): void };

const STEPS: Record<Exclude<Way, "button">, ReactNode[]> = {
  android: [
    <>
      Abra o menu do navegador, <strong>⋮</strong>.
    </>,
    <>
      Toque em <strong>Adicionar à tela inicial</strong> ou <strong>Instalar app</strong>.
    </>,
  ],
  "android-app": [
    <>Abra este site no Chrome.</>,
    <>
      No menu <strong>⋮</strong>, toque em <strong>Adicionar à tela inicial</strong> ou <strong>Instalar app</strong>.
    </>,
  ],
  ios: [
    <>
      Toque em <strong>Compartilhar</strong>. Se não aparecer, abra antes o menu do navegador.
    </>,
    <>
      Role a lista e toque em <strong>Adicionar à Tela de Início</strong>.
    </>,
    <>
      Confirme em <strong>Adicionar</strong>.
    </>,
  ],
  "ios-app": [
    <>Abra este site no Safari.</>,
    <>
      Toque em <strong>Compartilhar</strong> e depois em <strong>Adicionar à Tela de Início</strong>.
    </>,
  ],
};

export function isIos(way: Way) {
  return way === "ios" || way === "ios-app";
}

export function InstallSheet({ way, hasPlan, onInstall, onClose }: Props) {
  return (
    <Sheet
      title={isIos(way) ? "Adicionar à Tela de Início" : "Instalar o Planejei"}
      subtitle="Ele ganha um ícone no celular e abre em tela cheia."
      onClose={onClose}
    >
      {way !== "button" && (
        <ol className="install-steps">
          {STEPS[way].map((step, index) => (
            <li key={index}>{step}</li>
          ))}
        </ol>
      )}
      {/* On the iPhone, the installed app has its own storage. */}
      {isIos(way) && hasPlan && (
        <p>O app pode abrir sem o plano que está aqui. Para levar, exporte o CSV em Meu plano e importe no app.</p>
      )}
      <div className="dialog-actions install-actions">
        {way === "button" && (
          <button type="button" className="primary" onClick={onInstall}>
            Instalar
          </button>
        )}
        <button type="button" className="secondary" onClick={onClose}>
          {way === "button" ? "Agora não" : "Entendi"}
        </button>
      </div>
    </Sheet>
  );
}
