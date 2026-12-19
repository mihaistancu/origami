# Origami in 3D

A web app that shows how 220 origami models are folded, one step at a time, in 3D.

- Rotate and zoom the paper at any moment, including halfway through a fold
- Step forwards or backwards, play the whole sequence, or drag the slider to any point
- The active crease is highlighted and every step has a written instruction
- Search and filter the library, change the paper colour, and link straight to a step (`#crane/7`)

## Run it

```bash
npm start
```

Then open http://localhost:4173. You need Node 18 or later. There is nothing to install or build: it is plain JavaScript, and three.js is included in `vendor/`. Any static file host can serve the folder.

## Keyboard

| Key | Action |
| --- | --- |
| → / ← | Fold / unfold one step |
| Space | Play or pause |
| Home / End | Flat paper / finished model |

## What is in the library

| Group | Models |
| --- | --- |
| Birds, animals, sea and garden, food, clothes, objects, classic bases | 99 |
| Paper planes | 20 |
| Boxes and cards | 17 |
| Corrugations (Miura folds, chevrons, arcs) | 28 |
| Figures, letters and numbers folded from one strip | 56 |

The planes, trays, corrugations and strip figures are generated from shared recipes with different proportions. The rest are written out fold by fold. Some are simplified versions of the traditional model; the crane, for example, leaves out the step that narrows the neck and tail.

## How it works

`js/engine.js` treats the sheet as flat facets. A fold cuts the facets along a line, works out which layers have to move together, and rotates them rigidly. Reverse folds and box corners need real paper to bend for a moment, so those are solved numerically while keeping edge lengths fixed.

Models are short scripts in `js/models/`:

```js
p.start('diamond')
 .fold('Fold the top corner down to the bottom corner.', [-1, 0], [1, 0], [0, .5])
 .sym('Fold the two corners down for ears.', [-.4, 0], [-.7, -.3], [-.97, -.01]);
```

Each fold takes a line (two points) and a point on the side that moves, plus an optional number of layers.

## Check the models

```bash
npm test
```

This folds every model and fails if the paper tears, stretches by more than 3% of half the sheet's width, or jumps between steps. It does not check for layers passing through each other partway through a fold.

## Licence

MIT. three.js is included under its own MIT licence (`vendor/THREE-LICENSE`).
