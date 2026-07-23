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

export function MilkdownEditor({ defaultValue, onChange }) {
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
    crepe.create();
    crepeRef.current = crepe;

    return () => {
      cancelled = true;
      crepe.destroy();
    };
    // defaultValue is only read at mount time; callers remount (change `key`)
    // to load different content, matching Crepe's own create-once API.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div class="milkdown-editor" ref={rootRef} />;
}
