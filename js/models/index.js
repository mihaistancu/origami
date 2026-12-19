import figures from './figures.js';
import planes from './planes.js';
import boxes from './boxes.js';
import strips from './strips.js';
import sheets from './sheets.js';

export const CATEGORIES = [
  { name: 'Birds', note: 'From the crane to a nest of kite-base birds.' },
  { name: 'Animals', note: 'Faces and figures. Draw the eyes at the end.' },
  { name: 'Sea and Garden', note: 'Fish, insects, flowers and trees.' },
  { name: 'Food', note: 'Quick folds, mostly under six steps.' },
  { name: 'Things to Wear', note: 'Hats, clothes and hearts.' },
  { name: 'Objects', note: 'Cups, envelopes, houses and boats.' },
  { name: 'Classic Bases', note: 'The starting shapes behind many other models.' },
  { name: 'Paper Planes', note: 'Different noses and wings on one basic plan.' },
  { name: 'Boxes and Cards', note: 'Trays, tubes and things that stand up.' },
  { name: 'Corrugations', note: 'Whole sheets that move in one go.' },
  { name: 'Strip Figures', note: 'Folded from a single long strip.' },
  { name: 'Strip Letters', note: 'The alphabet and numbers, one strip each.' },
];
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const MODELS = [...figures, ...planes, ...boxes, ...sheets, ...strips].map(m => ({ level: 'Easy', up: 'white', ...m, id: slug(m.name) }));
