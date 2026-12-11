import assert from "node:assert/strict";
import { OpenPixl } from "@akatan/openpixl";

const requests = [];
const entity = {
  uid: "c13a8c61-80e5-4d46-963e-8cc92be4b955",
  key: "luna",
  name: "Luna",
  type: "character",
  prompt: "An orange fox",
  image: { url: "https://img.test/luna.png", width: 1024, height: 1024 },
  created_at: "now",
  updated_at: "now",
};
globalThis.fetch = async (url, options = {}) => {
  requests.push({ url: String(url), options });
  return {
    ok: true,
    text: async () => "",
    json: async () => {
      if (String(url).endsWith("/v1/entities")) return entity;
      if (String(url).endsWith("/v1/sessions")) return { session_id: "sess_test" };
      return {
        session_id: "sess_test",
        image: { url: "https://img.test/scene.png", width: 1024, height: 1024 },
        usage: { cost_usd: 0.01, user_cost_usd: 0.012, credits: "0.012", latency_ms: 900 },
        job_id: "gen_test",
      };
    },
  };
};

const openpixl = new OpenPixl({ apiKey: "test-key", baseUrl: "http://localhost:4000/api/openpixl/" });
const savedEntity = await openpixl.entities.create({
  key: "luna",
  name: "Luna",
  type: "character",
  prompt: "An orange fox",
  model: "openai/gpt-image-2.5-flare",
});
assert.equal(savedEntity.uid, entity.uid);
assert.equal(Object.hasOwn(savedEntity, "id"), false);

const session = await openpixl.session.create({
  model: "test-model",
  entityKeys: [savedEntity.key],
});
await openpixl.session.create({
  model: "test-model",
  entityUids: [savedEntity.uid],
});
await session.generate("smoke test");
await session.addEntity(savedEntity);

assert.deepEqual(requests.map(({ url }) => url), [
  "http://localhost:4000/api/openpixl/v1/entities",
  "http://localhost:4000/api/openpixl/v1/sessions",
  "http://localhost:4000/api/openpixl/v1/sessions",
  "http://localhost:4000/api/openpixl/v1/sessions/sess_test/generate",
  "http://localhost:4000/api/openpixl/v1/sessions/sess_test/entities",
]);
assert.deepEqual(JSON.parse(requests[0].options.body), {
  key: "luna",
  name: "Luna",
  type: "character",
  prompt: "An orange fox",
  model: "openai/gpt-image-2.5-flare",
});
assert.deepEqual(JSON.parse(requests[1].options.body), {
  model: "test-model",
  entity_keys: ["luna"],
});
assert.deepEqual(JSON.parse(requests[2].options.body), {
  model: "test-model",
  entity_uids: [savedEntity.uid],
});
assert.deepEqual(JSON.parse(requests[4].options.body), { entity_key: "luna" });

console.log("The SDK attaches entities by key and supports UID fallback.");
