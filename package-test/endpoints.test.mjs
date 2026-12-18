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
      if (String(url).endsWith("/v1/entities/by-key/luna")) {
        return options.method === "PATCH"
          ? { ...entity, name: "Luna the Fox", prompt: "A red fox" }
          : entity;
      }
      if (String(url).endsWith(`/v1/entities/${entity.uid}`)) {
        return { ...entity, name: "Luna the Fox", prompt: "A red fox" };
      }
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
const updatedEntity = await openpixl.entities.update(savedEntity.key, {
  name: "Luna the Fox",
  prompt: "A red fox",
});
assert.equal(updatedEntity.name, "Luna the Fox");

const session = await openpixl.session.create({
  model: "test-model",
  entityKeys: [savedEntity.key],
});
await openpixl.session.create({
  model: "test-model",
  entities: [{
    key: "nested-fox",
    name: "Nested Fox",
    type: "character",
    prompt: "A small fox",
    model: "openai/gpt-image-2.5-flare",
    config: { aspect_ratio: "1:1", quality: "low" },
  }],
});
await openpixl.session.create({
  model: "test-model",
  entityUids: [savedEntity.uid],
});
await session.generate("smoke test");
await session.addEntity("luna");
const keyedEntity = await openpixl.entities.get("luna");
assert.equal(keyedEntity.uid, entity.uid);
const uidEntity = await openpixl.entities.getByUid(savedEntity.uid);
assert.equal(uidEntity.uid, entity.uid);
await openpixl.entities.updateByUid(savedEntity.uid, { name: "Luna the Fox" });
await openpixl.entities.deleteByUid(savedEntity.uid);
await openpixl.entities.delete("luna");
await openpixl.entities.deleteByKey("luna");

assert.deepEqual(requests.map(({ url }) => url), [
  "http://localhost:4000/api/openpixl/v1/entities",
  "http://localhost:4000/api/openpixl/v1/entities/by-key/luna",
  "http://localhost:4000/api/openpixl/v1/sessions",
  "http://localhost:4000/api/openpixl/v1/sessions",
  "http://localhost:4000/api/openpixl/v1/sessions",
  "http://localhost:4000/api/openpixl/v1/sessions/sess_test/generate",
  "http://localhost:4000/api/openpixl/v1/sessions/sess_test/entities",
  "http://localhost:4000/api/openpixl/v1/entities/by-key/luna",
  `http://localhost:4000/api/openpixl/v1/entities/${entity.uid}`,
  `http://localhost:4000/api/openpixl/v1/entities/${entity.uid}`,
  `http://localhost:4000/api/openpixl/v1/entities/${entity.uid}`,
  "http://localhost:4000/api/openpixl/v1/entities/by-key/luna",
  "http://localhost:4000/api/openpixl/v1/entities/by-key/luna",
]);
assert.deepEqual(JSON.parse(requests[0].options.body), {
  key: "luna",
  name: "Luna",
  type: "character",
  prompt: "An orange fox",
  model: "openai/gpt-image-2.5-flare",
});
assert.equal(requests[1].options.method, "PATCH");
assert.deepEqual(JSON.parse(requests[1].options.body), {
  name: "Luna the Fox",
  prompt: "A red fox",
});
assert.deepEqual(JSON.parse(requests[2].options.body), {
  model: "test-model",
  entity_keys: ["luna"],
});
assert.deepEqual(JSON.parse(requests[3].options.body), {
  model: "test-model",
  entities: [{
    key: "nested-fox",
    name: "Nested Fox",
    type: "character",
    prompt: "A small fox",
    model: "openai/gpt-image-2.5-flare",
    image_config: { aspect_ratio: "1:1", quality: "low" },
  }],
});
assert.deepEqual(JSON.parse(requests[4].options.body), {
  model: "test-model",
  entity_uids: [savedEntity.uid],
});
assert.deepEqual(JSON.parse(requests[6].options.body), { entity_key: "luna" });
assert.deepEqual(requests.slice(7).map(({ options }) => options.method), [
  "GET",
  "GET",
  "PATCH",
  "DELETE",
  "DELETE",
  "DELETE",
]);
assert.deepEqual(JSON.parse(requests[9].options.body), { name: "Luna the Fox" });

console.log("The SDK defaults entity get/update/delete to keys and retains UID methods.");
