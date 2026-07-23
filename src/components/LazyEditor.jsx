import { useEffect, useState } from 'preact/hooks';

// The editor pulls in Milkdown/ProseMirror/CodeMirror/KaTeX — real weight
// (see DECISIONS.md). Dynamic-importing it means Home and the token screen,
// which is what every visit actually starts on, never pay for that weight.
let editorModulePromise = null;

export function LazyEditor(props) {
  const [Editor, setEditor] = useState(null);

  useEffect(() => {
    if (!editorModulePromise) {
      editorModulePromise = import('./Editor.jsx');
    }
    let cancelled = false;
    editorModulePromise.then((mod) => {
      if (!cancelled) setEditor(() => mod.Editor);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!Editor) return <p class="muted">Loading editor…</p>;
  return <Editor {...props} />;
}
