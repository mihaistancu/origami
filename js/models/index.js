import figures from './figures.js';
import figurines from './figurines.js';
import solids from './solids.js';

export const CATEGORIES = [
  { name: 'Solids', note: 'Hollow figures with real depth that stand on a table. The sheet is prepared flat and then raised into walls, roofs and a hull.' },
  { name: 'Inventions', note: 'Figures designed for this collection, each from one uncut square, in at least 40 folds.' },
  { name: 'Frog base', note: 'Seven relatives. They all start from the same base, which gives four long points and a peak, and only then become different figures.' },
  { name: 'Figures', note: 'Birds and a dragon, each from one uncut square.' },
];
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const MODELS = [...solids, ...figurines, ...figures].map(m => ({ level: 'Advanced', up: 'white', ...m, id: slug(m.name) }));
