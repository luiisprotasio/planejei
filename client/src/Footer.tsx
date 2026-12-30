/** `install`: only on a phone, while the app is not installed. */
type Props = { install?: { label: string; onOpen(): void } | null };

export function Footer({ install }: Props) {
  return (
    <footer className="footer">
      <div className="container">
        <span>Projeto independente, sem vínculo oficial com a UFMG.</span>
        <span>Confira os dados no SIGA antes da matrícula.</span>
        {install && (
          <button type="button" className="footer-install" onClick={install.onOpen}>
            {install.label}
          </button>
        )}
        <span lang="en">
          developed by <a href="https://github.com/luiisprotasio">luiisprotasio</a>
        </span>
      </div>
    </footer>
  );
}
