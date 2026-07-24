import { makeLazy } from './lazyImport.jsx';

export const LazySiteContent = makeLazy(() => import('./SiteContent.jsx'), 'SiteContent', 'Loading…');
