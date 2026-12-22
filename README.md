# Origami in 3D

**Open it: https://mihaistancu.github.io/origami/**

A web app that shows how 28 origami figures are folded, one step at a time, in 3D. Twenty-three of them were designed for this app and take 40 to 78 folds. Every one is folded from one whole square, without cutting.

- Turn the piece and zoom at any moment, including halfway through a fold. The light stays with you, so every side you turn towards you is lit
- Step forwards or backwards, play the whole sequence, or drag the slider to any point
- The active crease is highlighted and every step has a written instruction
- Switch to the bare mesh, or to the points of the sheet and the links between them, to see what is behind the picture
- Search the library, change the paper colour, and link straight to a step (`#crane/7`)
- Browse a catalog of 692 origami videos on YouTube by subject and level, with links to the figures you can fold here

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
| V | Next view: Paper, Mesh, Points |
| S | Simulated sheet on or off (Crane only, a prototype) |

## What is in the library

| Group | Models |
| --- | --- |
| Inventions | Swan (56), Hummingbird (51), Peacock (61), Wyvern (53), Flamingo (74), Ostrich (64), Stag Beetle (66), Scorpion (71), Octopus (78), Moon Rocket (70), Snail (45), Seahorse (45), Saxophone (41), Crescent Moon (54), Elf Boot (41), Heart (48), Croissant (44), Magic Lamp (47), Ram (70), Santa Hat (42), Chili Pepper (41), Moustache (74), Elephant (40) |
| Figures | Crane (27), Flapping Bird (27), Standing Crane (27), Dragon (43), Phoenix (43) |

A model has to meet these rules to be included:

1. At least 40 folds for the Inventions and more than 20 for the Figures, not counting turning the paper over or the final gathering. The test enforces this.
2. One whole square. Nothing is cut off, and no figure starts from a strip or another shape. The test enforces this.
3. A figure: an animal, a creature or an object you can recognise. Patterns and tessellations are left out.
4. A clear outline and a pose of its own.
5. It can be folded in reality: no paper passes through paper, and no movement needs the paper to stretch by more than 13 % anywhere (the most in the library is 11 %). The test enforces this too.
6. Every fold is made on the side you see. If the next fold belongs on the back, the piece is turned over first. The test enforces this as well.

The third and fourth are judged by eye. There is no accepted measure of beauty in origami.

The library holds traditional models, variations on them, and figurines designed for this app. The Crane and the Flapping Bird are traditional; the others are variations or this app's own designs on traditional bases. Works by living designers are left out because their diagrams and crease patterns need the designer's permission.

## The video catalog

Press **Videos** in the library. `catalog.json` lists 692 videos: 361 easy, 231 intermediate and 100 advanced, about 118 subjects. Each has its title, its channel, the designer if the title names one, a subject and a level. A click opens the video on YouTube.

- It is broad, but it is not every origami video there is. The videos were found with web searches for one subject after another. Each one was online when it was added (December 2026).
- 238 levels come from the video's title or description. The other 454 are estimates, made from the subject, the designer and the kind of model, and are marked "about".
- Some videos use several sheets, or show a finished model without teaching it. These are marked.
- Subjects that have a figure in this app lead to it. The figure is not always the design from the video: works by living designers are linked, not copied.
- The preview pictures come from YouTube. They are loaded only when the list is open.

## How the inventions are built

Each one starts from a base with as many points as the figure needs, and every point is then shaped into a part of the body.

- Swan grows out of a kite shape: neck and tail are points tucked inside out, and the wings are folded like a fan. The neck is then crimped seven times, a narrow wedge on both sides each time, so that it bends forward in an arc instead of a kink.
- Hummingbird, Peacock and Wyvern use the bird base: two narrow points for head and tail, two wide ones for wings, pleated in different ways.
- Flamingo, Ostrich, Stag Beetle, Scorpion, Octopus and Moon Rocket use the frog base, which gives four long narrow points and a thick body. The points become necks, beaks, jaws, legs, feet, claws or arms, depending on where each one is turned inside out and how often. The neck of the Flamingo is crimped into an arc like the Swan's.
- Snail, Seahorse, Saxophone and Elf Boot are kite shapes too, but one long point is crimped again and again: a small wedge is folded in on both sides, and the point turns by a few degrees. Eighteen wedges, each a little smaller than the last, roll up a shell; sixteen equal ones make the bow of the saxophone.
- Crescent Moon and Heart use the fish base, a slender shape with a point at each end. Both points are crimped at the same time, wedge after wedge from the middle to the tips. For the Heart one large wedge first bends the strip to a V.
- Croissant and Magic Lamp stop halfway to that slender shape, so the body stays wide. The lamp's handle is crimped to the inside and its spout to the outside.
- Moustache is the slender shape again. Both ends are crimped from the tips to the middle, tightly at first and then more and more gently.
- Elephant is a kite folded in half. The thin end is crimped fourteen times and becomes the trunk; the two loose corners swing out and become the ears.
- The Ram uses the same wide fish base: both ends roll up into horns, and the middle is the face.
- Santa Hat and Chili Pepper show both sides of the paper. The brim of the hat is one corner of the square, rolled up in narrow strips before the cone is folded.

The limbs of the frog-base figures show both sides of the paper in turn, so these are folded from paper dyed through: the inner side is a slightly lighter tone of the same colour.

## How it works

The app plays each model like a video of someone folding it. Every hand movement happens on its own, in real time.

- `js/engine.js` keeps track of the folded states: which panels exist, where they lie and in which order they are stacked.
- `js/motion.js` plays the part of the hands. It breaks every step into single movements. Collapses, petal folds, squash folds, rabbit ears and reverse folds follow exact hinge paths. When the second or third bend is made in a limb, everything on the same fold opens together like a book by the same angle, as in real paper, so that hardly anything has to stretch. To push a point inside, one half of the piece is held still, as a person would do it, and the other one swings away.
- `js/sheet.js` simulates the flap being moved. The paper cannot stretch, resists bending, has weight and inertia, is slowed by the air and rests on the table. For a new fold the tip is carried to its place and laid down first, however many layers there are. The paper on both sides of the fold bulges up in a round bend, so no crease shows yet: where the tip lies decides where the crease will fall. Thick stacks stay straight beyond the bend, like a board. Then an invisible thumb runs along it from one end to the other and sets the crease behind it. The test checks this for every new crease. Layers change places in the stack where the paper turns over, so at the crease each one runs on smoothly into the paper lying still; the test checks that too. It also checks that the tip is in place before the thumb starts, that layers keep their order all over the curl, and that flaps standing out of a finished model stay joined at their creases. A crease through several layers is one line on the innermost layer, the one that gets it; the outer layers pass around it. The test checks that this line never splits.
- `js/mesh.js` draws the paper as a solid body, not as a surface: a coloured face, a white face, cut edges and round folds, closed on all sides. One layer is 0.03 mm thick at a sheet size of 15 cm, about as thin as the finest origami papers, so panels lie flat and straight even where many layers meet. For every movement all layers are cut along the same lines, so that layers lying on each other bend in exactly the same way and cannot poke through each other. Around places where many creases meet, the panels are cut more finely.
- `js/press.js` shapes pressed folds. A fold with many layers does not end in a square block: its two sides run in parallel, then curve together and meet in one sharp edge, the crease. Where several creases meet, all layers around that spot run together into one point, as they do in real paper. Two folds that lie back to back on one line each stay on their own side of it.
- A whole stack bent up out of the flat, like the Scorpion's tail, does not kink at one line: it curves evenly over a short length (`bend` in a lift, 4.5 mm for the tail) and runs on straight, with every layer the same distance from the middle of the curve.
- `js/lean.js` works out how the segments of a curl rest on each other. In a point that has been crimped twenty times every segment lies on the one before, like roof tiles. Stacked level they would climb like stairs, to about 300 layers, though only a few layers of paper lie at any one spot. So each segment is a stiff tile that may lean, all of them are pressed together, and none may pass into another.
- `js/studio.js` lights the paper like a photo on a plain white background, with no table and no shadow around the piece. The light is fixed to the viewer: a large soft window up to the left and an even white dome behind the viewer, split into 36 small lights, each with its own shadow so that folds grow a little darker inside. When you drag, the piece turns in this light, so whatever side you look at is lit. While nothing moves, 96 slightly different pictures are averaged into one. While the piece turns or the paper moves, the light already worked out travels along with every spot of the paper, corrected for the new angle to the light, so shading stays smooth in motion too.
- `js/looks.js` draws the two other views, without light, shadow or texture: the triangles of the drawing, and evenly spread points of the sheet with their links, blue where the paper is flat and orange where it is bent.
- `js/view.js` keeps the piece in the middle of the picture. A fold shifts the middle of the piece: a square folded in half lies on one side of where it lay before. So while the hands move the paper, the whole piece glides by just as much the other way, in one straight line, exactly as far as the hands have come. Creases that are only pressed and opened again move nothing, and nothing bobs up and down with a lifted flap. The direction of view and the distance change only while the piece is turned anyway, and it turns on the spot, about its own middle. When the last fold is done the viewer comes closer once.
- `js/catalog.js` shows the video catalog. It loads `catalog.json` the first time the list is opened.
- `js/collide.js` finds paper that passes through paper: in the flat states (impossible layer orders), while the paper moves (how deep one panel reaches through another), and where whole panels turn (no layer may come out on the other side of a layer it lay on, however closely they lie).

## Prototype: a simulated sheet

For the Crane there is a second way to show the paper: press **Simulated sheet** (or S). The square is a net of about 1,500 points 3 mm apart, cut along every crease. The same invisible hands as above lead it, but the sheet itself keeps to three rules: lines of the net cannot stretch, an unfolded panel resists bending, and no point or line may pass through a layer of paper.

- `js/cloth.js` is the sheet. Each short time step the hands move every small triangle of the net rigidly to where the drawing has it. A solve over the whole sheet then finds the nearest placement that does not stretch. After that, bending and collisions are worked out point by point. Where the drawing has two layers clearly apart, it decides which side of a layer a piece of paper belongs on; elsewhere the side it was on a moment ago decides.
- `tools/bake.mjs` runs the sheet offline (`node tools/bake.mjs crane`) at 60 steps a second and stores 15 frames a second in `sims/crane.bin` (about 4 MB). The log gives, for every step, the largest stretch, how far the sheet is from the hands and how many points ended up inside other paper.
- `js/simsheet.js` plays those frames back in the browser and smooths between them.

This is a test, not a replacement, and the normal view is now the better one. The stored frames were made from an earlier version of the drawing with thicker paper. The net is too coarse for the narrow tips, so white bits show at the head and tail, and where a corner is folded and unfolded again, and in the reverse folds of the neck and tail, paper still gets through paper in places.

## Check the models

```bash
npm test
```

`npm test -- crane scorpion` checks just those models. Without names it folds every model and checks that every figure is folded from one whole square, that the paper never tears, jumps, rushes or passes through itself, and that each step ends exactly where the next one begins. It also checks on the drawn paper that all layers lie in the right order after every step, that the paper is closed on all sides, that the piece keeps still in the middle of the picture while it is folded, and that every fold is made on the side one sees.

## Licence

MIT. three.js is included under its own MIT licence (`vendor/THREE-LICENSE`).
