import { useEffect, useState } from 'preact/hooks';

// Shared machinery behind LazyEditor and LazySession: both pull in
// Milkdown's dependency graph (see DECISIONS.md), so both are dynamic-
// imported to keep Home and the token screen light. The import promise is
// cached at module scope so navigating back and forth doesn't re-fetch.
export function makeLazy(loader, exportName, loadingText) {
  let modulePromise = null;
  return function Lazy(props) {
    const [Component, setComponent] = useState(null);

    useEffect(() => {
      if (!modulePromise) modulePromise = loader();
      let cancelled = false;
      modulePromise.then((mod) => {
        if (!cancelled) setComponent(() => mod[exportName]);
      });
      return () => {
        cancelled = true;
      };
    }, []);

    if (!Component) return <p class="muted">{loadingText}</p>;
    return <Component {...props} />;
  };
}
