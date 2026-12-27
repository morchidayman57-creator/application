import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import 'katex/dist/katex.min.css';
import { App } from './App';
import { db } from './data/db';
import { prepare } from './data/repo';
import './styles/index.css';

/** Un écran de secours simple, qui ne dépend de rien d'autre. */
function Trouble({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="trouble">
      <h1>{title}</h1>
      {children}
      <button type="button" className="button button-principal" onClick={() => location.reload()}>
        <span>Recharger l’appli</span>
      </button>
    </main>
  );
}

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Trouble title="L’appli a rencontré un problème">
        <p>Tes fiches et tes résultats sont toujours enregistrés.</p>
      </Trouble>
    );
  }
}

const root = createRoot(document.getElementById('root')!);

prepare(db).then(
  () =>
    root.render(
      <StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </StrictMode>,
    ),
  (error: unknown) => {
    console.error(error);
    root.render(
      <Trouble title="Impossible d’ouvrir tes données">
        <p>
          Vérifie que Safari n’est pas en navigation privée et qu’il reste de la place sur ton
          iPhone, puis réessaie.
        </p>
      </Trouble>,
    );
  },
);
