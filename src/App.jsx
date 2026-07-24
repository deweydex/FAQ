import { useState } from 'preact/hooks';
import { hasToken, clearToken } from './lib/storage.js';
import { TokenEntry } from './components/TokenEntry.jsx';
import { Home } from './components/Home.jsx';
import { LazyEditor } from './components/LazyEditor.jsx';
import { LazySession } from './components/LazySession.jsx';
import { LazySiteContent } from './components/LazySiteContent.jsx';
import { Settings } from './components/Settings.jsx';

export function App() {
  const [connected, setConnected] = useState(hasToken());
  // view: { name: 'home' } | { name: 'editor', path?: string, piece?: object } | { name: 'session' } | { name: 'settings' } | { name: 'siteContent' }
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

  function openSettings() {
    setView({ name: 'settings' });
  }

  function openSiteContent() {
    setView({ name: 'siteContent' });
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

  if (view.name === 'settings') {
    return <Settings onBack={backToHome} onForgetToken={forgetToken} onOpenSiteContent={openSiteContent} />;
  }

  if (view.name === 'siteContent') {
    return <LazySiteContent onBack={openSettings} />;
  }

  return (
    <Home
      onOpenPiece={openPiece}
      onPieceCreated={openCreatedPiece}
      onOpenSettings={openSettings}
      onStartSession={startSession}
    />
  );
}
