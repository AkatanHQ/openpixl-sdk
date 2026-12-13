// Everything one by one: the style, then the entities, then the session, then the scenes.
//   node test-scripts/separate.dev.mjs
// To use your own style, fill in STYLE_IMAGE or STYLE_WORDS below.
import { model, openpixl, ownStyle, printEntity, printScene, printTotal, run, timed } from "./_setup.mjs";

// Your own style, both optional. Leave them empty to have a style generated.
const STYLE_IMAGE = ""; // a file next to this script ("./my-style.png"), a full path, or a URL
const STYLE_WORDS = ""; // e.g. "Flat vector art with bold outlines"

const styleKey = `style-${run}`;
const keys = { luna: `luna-${run}`, milo: `milo-${run}` };

console.log("This example makes about 5 image generations; all are billable.");

// 1. The style: yours if you gave one, otherwise a generated one.
const yours = ownStyle(styleKey, { picture: STYLE_IMAGE, words: STYLE_WORDS });
const style = await timed(yours ? "1. Your style" : "1. A generated style", () => (
  openpixl.entities.create(yours ?? {
    key: styleKey,
    name: "Style",
    type: "style",
    prompt: "Soft watercolor children's book illustration, thin ink outlines, warm pastel colors",
    model,
  })
));
await printEntity(styleKey);
console.log(`    credits ${style.usage.credits}`);

// 2. The entities, in parallel, each drawn in that style.
const entities = await timed("2. Entities", () => Promise.all([
  openpixl.entities.create({
    key: keys.luna,
    name: "Luna",
    type: "character",
    prompt: "A small orange fox wearing a blue scarf, full body",
    model,
    styleKey,
  }),
  openpixl.entities.create({
    key: keys.milo,
    name: "Milo",
    type: "character",
    prompt: "A round grey owl with big glasses, full body",
    model,
    styleKey,
  }),
]));
for (const entity of entities) {
  await printEntity(entity.key);
  console.log(`    credits ${entity.usage.credits}`);
}

// 3. A session that links what was just saved. This generates nothing.
const session = await timed("3. Session", () => (
  openpixl.session.create({ model, entityKeys: [styleKey, keys.luna, keys.milo] })
));
console.log("  Session ID:", session.sessionId);

// 4. The scenes, in parallel.
const scenes = await timed("4. Two scenes in parallel", () => Promise.all([
  session.generate(`entity<${keys.luna}> in a sunny meadow`),
  session.generate(`entity<${keys.milo}> reading in a library at night`),
]));
printScene("meadow", scenes[0]);
printScene("library", scenes[1]);

// The style and entities above were created outside the session, so they are not in this total.
await printTotal(session);
