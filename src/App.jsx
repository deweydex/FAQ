import { useState } from 'preact/hooks';
import { hasToken, clearToken } from './lib/storage.js';
import { TokenEntry } from './components/TokenEntry.jsx';
import { Home } from './components/Home.jsx';
import { LazyEditor } from './components/LazyEditor.jsx';

export function App() {
  const [connected, setConnected] = useState(hasToken());
  // view: { name: 'home' } | { name: 'editor', path?: string, piece?: object }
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

  return <Home onOpenPiece={openPiece} onPieceCreated={openCreatedPiece} onForgetToken={forgetToken} />;
}
