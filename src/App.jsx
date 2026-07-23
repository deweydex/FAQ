import { useState } from 'preact/hooks';
import { hasToken, clearToken } from './lib/storage.js';
import { TokenEntry } from './components/TokenEntry.jsx';
import { Home } from './components/Home.jsx';
import { LazyEditor } from './components/LazyEditor.jsx';
import { LazySession } from './components/LazySession.jsx';

export function App() {
  const [connected, setConnected] = useState(hasToken());
  // view: { name: 'home' } | { name: 'editor', path?: string, piece?: object } | { name: 'session' }
  const [view, setView] = useState({ name: 'home' });

  if (!connected) {
    return <TokenEntry onTokenSaved={() => setConnected(true)} />;
  }

  function openPiece(path) {
    setView({ name: 'editor', path });
  }

  function openCreatedPiece(piece) {
    setView({ name: 'editor', piece });
  }

  function backToHome() {
    setView({ name: 'home' });
  }

  function startSession() {
    setView({ name: 'session' });
  }

  function forgetToken() {
    clearToken();
    setConnected(false);
    setView({ name: 'home' });
  }

  if (view.name === 'editor') {
    return (
      <LazyEditor
        path={view.path}
        initialPiece={view.piece}
        onBack={backToHome}
        onDeleted={backToHome}
      />
    );
  }

  if (view.name === 'session') {
    return <LazySession onBack={backToHome} />;
  }

  return (
    <Home
      onOpenPiece={openPiece}
      onPieceCreated={openCreatedPiece}
      onForgetToken={forgetToken}
      onStartSession={startSession}
    />
  );
}
