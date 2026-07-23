import { makeLazy } from './lazyImport.jsx';

export const LazySession = makeLazy(() => import('./Session.jsx'), 'Session', 'Loading session…');
