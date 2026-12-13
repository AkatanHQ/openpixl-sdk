// Everything in one go: one session.create() call makes the style and the entities.
//   node test-scripts/flow.dev.mjs
// To use your own style, fill in STYLE_IMAGE or STYLE_WORDS below.
import { model, openpixl, ownStyle, printEntity, printScene, printTotal, run, timed } from "./_setup.mjs";

// Your own style, both optional. Leave them empty to have a style generated.
const STYLE_IMAGE = ""; // a file next to this script ("./my-style.png"), a full path, or a URL
const STYLE_WORDS = ""; // e.g. "Flat vector art with bold outlines"

const keys = { luna: `luna-${run}`, milo: `milo-${run}` };
// Not created up front: the API generates it when a prompt first mentions it.
const unknownKey = `hedgehog-${run}`;
const style = ownStyle(`style-${run}`, { picture: STYLE_IMAGE, words: STYLE_WORDS });

console.log("This example makes about 7 image generations; all are billable.");
console.log(style ? "Using your style." : "No style given: one is generated for this session.");

const session = await timed("1. Session: style first, then both entities in parallel", () => (
  openpixl.session.create({
    model,
    entities: [
      // Without a style of your own, leave it out and the API generates one.
      ...(style ? [style] : []),
      {
        key: keys.luna,
        name: "Luna",
        type: "character",
        prompt: "A small orange fox wearing a blue scarf, full body",
        model,
      },
      {
        key: keys.milo,
        name: "Milo",
        type: "character",
        prompt: "A round grey owl with big glasses, full body",
        model,
      },
    ],
  })
));
console.log("  Session ID:", session.sessionId);
// Includes the generated style.
for (const key of (await session.getState()).entity_keys) await printEntity(key);

const scenes = await timed("2. Two scenes in parallel", () => Promise.all([
  session.generate(`entity<${keys.luna}> in a sunny meadow`),
  session.generate(`entity<${keys.milo}> reading in a library at night`),
]));
printScene("meadow", scenes[0]);
printScene("library", scenes[1]);

const picnic = await timed("3. A scene with an entity that does not exist yet", () => (
  session.generate(
    `entity<${keys.luna}> and entity<${keys.milo}> share a picnic with entity<${unknownKey}>`,
  )
));
printScene("picnic", picnic);
await printEntity(unknownKey);

await printTotal(session);
