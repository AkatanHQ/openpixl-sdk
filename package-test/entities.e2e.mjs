import assert from "node:assert/strict";
import { parseArgs } from "node:util";
import { randomUUID } from "node:crypto";
import { OpenPixl } from "../dist/index.js";

const { values } = parseArgs({
  options: {
    "base-url": { type: "string" },
    "allow-remote": { type: "boolean", default: false },
    "confirm-paid": { type: "boolean", default: false },
    keep: { type: "boolean", default: false },
    model: { type: "string", default: "openai/gpt-image-2.5-flare" },
  },
});

const apiKey = process.env.OPENPIXL_API_KEY;
if (!apiKey) throw new Error("Set OPENPIXL_API_KEY to a development or staging API key.");
if (!values["confirm-paid"]) {
  throw new Error(
    "This test makes two billable image generations. Re-run with --confirm-paid to continue.",
  );
}

const baseUrl = (
  values["base-url"]
  ?? process.env.OPENPIXL_API_BASE_URL
  ?? "http://localhost:4000/api/openpixl"
).replace(/\/+$/, "");
const hostname = new URL(baseUrl).hostname;
if (hostname === "api.akatan.io") {
  throw new Error("This test script refuses to run against the production OpenPixl API.");
}
if (!["localhost", "127.0.0.1", "::1"].includes(hostname) && !values["allow-remote"]) {
  throw new Error("Use a local API URL or pass --allow-remote for a non-production staging host.");
}

const openpixl = new OpenPixl({ apiKey, baseUrl });
const key = `e2e-${randomUUID()}`;
let entity;
let firstSession;
let secondSession;

try {
  firstSession = await openpixl.session.create({
    model: values.model,
    entities: [{
      key,
      name: "OpenPixl reusable entity test",
      type: "character",
      prompt: "A friendly small orange fox, full body, centered, clean illustration",
      model: values.model,
      config: { aspect_ratio: "1:1", quality: "low" },
    }],
    config: { aspect_ratio: "1:1", quality: "low" },
  });
  entity = await openpixl.entities.get(key);
  assert.match(entity.uid, /^[0-9a-f-]{36}$/i);
  assert.equal(Object.hasOwn(entity, "id"), false);
  assert.ok(entity.image?.url, "created entity did not return a stored image URL");
  console.log(`PASS session creation stored its entity organization-wide: ${entity.uid}`);

  await assert.rejects(
    () => openpixl.session.create({
      model: values.model,
      entities: [{
        key,
        name: "Duplicate entity test",
        type: "character",
        prompt: "This should be rejected before generation",
        model: values.model,
      }],
    }),
    (error) => error.statusCode === 409,
  );
  console.log("PASS nested duplicate entity key returns HTTP 409 before image generation");

  const listed = await openpixl.entities.list();
  assert.ok(listed.entities.some((item) => item.uid === entity.uid));
  assert.equal(Object.hasOwn(listed.entities.find((item) => item.uid === entity.uid), "id"), false);
  assert.equal((await openpixl.entities.get(entity.key)).uid, entity.uid);
  assert.equal((await openpixl.entities.getByUid(entity.uid)).uid, entity.uid);
  console.log("PASS entity lookup defaults to key and supports UID fallback");

  await assert.rejects(
    () => openpixl.session.create({
      model: values.model,
      entityKeys: [`missing-${randomUUID()}`],
    }),
    (error) => error.statusCode === 404,
  );
  console.log("PASS unknown entity key returns HTTP 404");

  secondSession = await openpixl.session.create({
    model: values.model,
    entityKeys: [entity.key],
    config: { aspect_ratio: "1:1", quality: "low" },
  });
  const state = await firstSession.getState();
  const secondState = await secondSession.getState();
  assert.match(state.organization_uid, /^[0-9a-f-]{36}$/i);
  assert.equal(Object.hasOwn(state, "organization_id"), false);
  assert.equal(Object.hasOwn(state, "id"), false);
  assert.deepEqual(state.entity_keys, [entity.key]);
  assert.deepEqual(state.entity_uids, [entity.uid]);
  assert.deepEqual(secondState.entity_keys, [entity.key]);
  assert.deepEqual(secondState.entity_uids, [entity.uid]);
  console.log("PASS one organization entity key is linked to two sessions");

  await assert.rejects(
    () => firstSession.addEntity(entity),
    (error) => error.statusCode === 409,
  );
  console.log("PASS attaching the same entity key twice returns HTTP 409");

  const generated = await firstSession.generate(`entity<${entity.key}> standing in a sunny meadow`);
  assert.ok(generated.image.url);
  console.log(`PASS session generation used the linked entity (credits: ${generated.usage.credits})`);
} finally {
  if (!values.keep) {
    await secondSession?.destroy().catch((error) => console.error("Session cleanup failed:", error.message));
    await firstSession?.destroy().catch((error) => console.error("Session cleanup failed:", error.message));
    entity ??= await openpixl.entities.get(key).catch(() => null);
    if (entity) {
      await openpixl.entities.delete(entity.key)
        .catch((error) => console.error("Entity cleanup failed:", error.message));
    }
  } else {
    console.log(`Keeping entity ${entity?.uid ?? "(not created)"} and test sessions.`);
  }
}
