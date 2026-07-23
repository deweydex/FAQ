import { makeLazy } from './lazyImport.jsx';

export const LazyEditor = makeLazy(() => import('./Editor.jsx'), 'Editor', 'Loading editor…');
