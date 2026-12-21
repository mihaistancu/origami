import figures from './figures.js';
import figurines from './figurines.js';
import classics from './classics.js';

export const CATEGORIES = [
  { name: 'Inventions', note: 'Figures designed for this collection, each from one uncut square and with at least 40 folds.' },
  { name: 'Classics', note: 'Easy to intermediate figures on traditional bases, each from one uncut square.' },
  { name: 'Figures', note: 'Birds and a dragon, each from one uncut square.' },
];
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const MODELS = [...figurines, ...classics, ...figures].map(m => ({ level: 'Advanced', up: 'white', ...m, id: slug(m.name) }));
