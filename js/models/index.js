import figures from './figures.js';
import figurines from './figurines.js';
import inventions from './inventions.js';

export const CATEGORIES = [
  { name: 'Inventions', note: 'Figures designed for this collection, each from one uncut square, in at least 30 steps or 40 folds.' },
  { name: 'Figures', note: 'Birds and a dragon, each from one uncut square.' },
];
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const MODELS = [...inventions, ...figurines, ...figures].map(m => ({ level: 'Advanced', up: 'white', ...m, id: slug(m.name) }));
