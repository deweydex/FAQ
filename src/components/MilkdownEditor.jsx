import { useEffect, useRef } from 'preact/hooks';
import { Crepe } from '@milkdown/crepe';
import '@milkdown/crepe/theme/common/style.css';
import '@milkdown/crepe/theme/classic.css';
import 'katex/dist/katex.min.css';

// Wraps Milkdown's Crepe editor (vanilla JS API, framework-agnostic) for use
// inside a Preact component. Images are left off — the plan defers media to
// its own phase — and the AI/top-bar features aren't wanted here.
const FEATURES = {
  [Crepe.Feature.ImageBlock]: false,
  [Crepe.Feature.Toolbar]: false,
  [Crepe.Feature.TopBar]: false,
  [Crepe.Feature.AI]: false,
};

export function MilkdownEditor({ defaultValue, onChange, onReady, spellcheck = true }) {
  const rootRef = useRef(null);
  const crepeRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    const crepe = new Crepe({
      root: rootRef.current,
      defaultValue: defaultValue || '',
      features: FEATURES,
    });
    crepe.on((listener) => {
      listener.markdownUpdated((_ctx, markdown) => {
        if (!cancelled) onChange(markdown);
      });
    });
    crepe.create().then(() => {
      if (cancelled) return;
      crepeRef.current = crepe;
      // markdownUpdated doesn't fire perfectly synchronously with typing —
      // there's a beat of internal scheduling delay — so a Save triggered
      // right after the last keystroke could otherwise commit a stale
      // (possibly still-empty) body. Exposing getMarkdown() lets callers
      // pull the actual current content at the moment they commit, instead
      // of only trusting the last onChange value.
      if (onReady) onReady({ getMarkdown: () => crepe.getMarkdown() });
      // Crepe/ProseMirror don't expose a spellcheck option, so it's set
      // directly on the contenteditable element it creates.
      const editable = rootRef.current?.querySelector('[contenteditable]');
      if (editable) editable.spellcheck = spellcheck;
    });

    return () => {
      cancelled = true;
      crepe.destroy();
    };
    // defaultValue is only read at mount time; callers remount (change `key`)
    // to load different content, matching Crepe's own create-once API.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Applied separately from the mount effect so toggling the Settings
  // checkbox updates an already-open editor without remounting it.
  useEffect(() => {
    const editable = rootRef.current?.querySelector('[contenteditable]');
    if (editable) editable.spellcheck = spellcheck;
  }, [spellcheck]);

  return <div class="milkdown-editor" ref={rootRef} />;
}
