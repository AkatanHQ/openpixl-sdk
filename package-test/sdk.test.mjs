import assert from "node:assert/strict";
import test from "node:test";
import { OpenPixl, OpenPixlError } from "@akatan/openpixl";

const BASE = "http://localhost:4000/api/openpixl";

/** Replaces fetch with a queue of canned responses and records every request. */
function mockFetch(...responses) {
  const requests = [];
  globalThis.fetch = async (url, options = {}) => {
    requests.push({ url: String(url), method: options.method, body: options.body && JSON.parse(options.body), signal: options.signal });
    const next = responses.shift();
    if (typeof next === "function") return next(options);
    const { status = 200, body = {}, headers = {} } = next ?? {};
    return new Response(status === 204 ? null : JSON.stringify(body), { status, headers });
  };
  return requests;
}

const client = (config = {}) => new OpenPixl({ apiKey: "test-key", baseUrl: BASE, ...config });
const generated = {
  session_id: "sess_1",
  image: { id: "8d0f7a4e-1b2c-4d3e-8f90-123456789abc", url: "https://img.test/a.webp", width: 1024, height: 1024, stored: true, expires_at: null },
  usage: { cost_usd: 0.04, credits: "0.048", latency_ms: 900 },
  job_id: "gen_1",
};

test("generate sends store and entityState; an array is still read as entityState", async () => {
  const requests = mockFetch({ body: generated }, { body: generated }, { body: generated });
  const session = client().session.resume("sess_1");
  const result = await session.generate("entity<luna> in the rain", { store: false, entityState: ["luna is wet"] });
  await session.generate("entity<luna> again", ["luna is dry"]);
  await session.generate("no options");
  assert.equal(result.image.stored, true);
  assert.deepEqual(requests.map(({ body }) => body), [
    { prompt: "entity<luna> in the rain", entity_state: ["luna is wet"], store: false },
    { prompt: "entity<luna> again", entity_state: ["luna is dry"] },
    { prompt: "no options" },
  ]);
  assert.equal(requests[0].url, `${BASE}/v1/sessions/sess_1/generate`);
});

test("images: list with filters, get, store and delete", async () => {
  const page = { images: [], next_before: null, storage: { store_images: true, stored_images: 0 } };
  const requests = mockFetch({ body: page }, { body: {} }, { body: { stored: true } }, { status: 204 });
  const openpixl = client();
  const list = await openpixl.images.list({ limit: 5, kind: "scene", stored: false, sessionId: "sess_1" });
  await openpixl.images.get("img-1");
  const stored = await openpixl.images.store("img-1");
  assert.equal(await openpixl.images.delete("img-1"), undefined);
  assert.deepEqual(list, page);
  assert.equal(stored.stored, true);
  assert.deepEqual(requests.map(({ method, url }) => `${method} ${url}`), [
    `GET ${BASE}/v1/images?limit=5&kind=scene&stored=false&session_id=sess_1`,
    `GET ${BASE}/v1/images/img-1`,
    `POST ${BASE}/v1/images/img-1/store`,
    `DELETE ${BASE}/v1/images/img-1`,
  ]);
});

test("sessions.list passes the limit", async () => {
  const requests = mockFetch({ body: { sessions: [] } }, { body: { sessions: [] } });
  await client().session.list({ limit: 3 });
  await client().session.list();
  assert.deepEqual(requests.map(({ url }) => url), [`${BASE}/v1/sessions?limit=3`, `${BASE}/v1/sessions`]);
});

test("API errors are parsed into code, details and request id", async () => {
  mockFetch({
    status: 402,
    body: {
      error: "Insufficient balance. Add funds in the OpenPixl console.",
      code: "insufficient_balance",
      details: { balance: "0.01", required: "0.048" },
      request_id: "req_1",
    },
  });
  const error = await client().session.resume("sess_1").generate("x").catch((caught) => caught);
  assert.ok(error instanceof OpenPixlError);
  assert.equal(error.statusCode, 402);
  assert.equal(error.code, "insufficient_balance");
  assert.deepEqual(error.details, { balance: "0.01", required: "0.048" });
  assert.equal(error.requestId, "req_1");
  assert.equal(error.message, "Generation failed: Insufficient balance. Add funds in the OpenPixl console.");
});

test("a non-JSON error body still gives a readable message", async () => {
  mockFetch(() => new Response("Bad gateway", { status: 400 }));
  const error = await client().entities.get("luna").catch((caught) => caught);
  assert.equal(error.statusCode, 400);
  assert.equal(error.code, undefined);
  assert.equal(error.message, "Failed to get entity: Bad gateway");
});

test("reads are retried after 503 and 429 (waiting for the rate-limit reset)", async () => {
  const requests = mockFetch(
    { status: 503, body: { error: "unavailable" } },
    { status: 429, body: { error: "Rate limit exceeded" }, headers: { "X-RateLimit-Reset": "0" } },
    { body: { entities: [] } },
  );
  assert.deepEqual(await client().entities.list(), { entities: [] });
  assert.equal(requests.length, 3);
});

test("reads give up after maxRetries", async () => {
  const requests = mockFetch({ status: 502, body: { error: "a" } }, { status: 502, body: { error: "b" } });
  const error = await client({ maxRetries: 1 }).entities.list().catch((caught) => caught);
  assert.equal(error.statusCode, 502);
  assert.equal(requests.length, 2);
});

test("billable requests are never retried", async () => {
  const requests = mockFetch({ status: 503, body: { error: "unavailable" } }, { body: generated });
  const openpixl = client();
  const error = await openpixl.session.resume("sess_1").generate("x").catch((caught) => caught);
  assert.equal(error.statusCode, 503);
  assert.equal(requests.length, 1);

  mockFetch({ status: 503, body: {} }, { body: {} });
  await assert.rejects(openpixl.entities.create({ name: "Luna", prompt: "fox", model: "m" }), { statusCode: 503 });
});

test("a request that gets no response in timeoutMs fails with code timeout", async () => {
  const hang = (options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener("abort", () => reject(options.signal.reason));
  });
  const requests = mockFetch(hang);
  const error = await client({ timeoutMs: 30, maxRetries: 0 }).session.resume("s").getState().catch((caught) => caught);
  assert.equal(error.statusCode, 0);
  assert.equal(error.code, "timeout");
  assert.equal(requests.length, 1);
});

test("a network error is retried for reads and reported with code network_error", async () => {
  const fail = () => Promise.reject(new TypeError("fetch failed"));
  const requests = mockFetch(fail, fail);
  const error = await client({ maxRetries: 1 }).images.get("img").catch((caught) => caught);
  assert.equal(error.code, "network_error");
  assert.equal(error.message, "Failed to get image: fetch failed");
  assert.equal(requests.length, 2);
});

test("the key's prefix picks the API; baseUrl overrides it", async () => {
  const requests = mockFetch({ body: { models: [] } }, { body: { models: [] } }, { body: { models: [] } }, { body: { models: [] } }, { body: { models: [] } });
  await new OpenPixl({ apiKey: "opx_live_abc" }).models.list();
  await new OpenPixl({ apiKey: "opx_test_abc" }).models.list();
  await new OpenPixl({ apiKey: "opx_dev_abc" }).models.list();
  await new OpenPixl({ apiKey: "something-else" }).models.list();
  await new OpenPixl({ apiKey: "opx_live_abc", baseUrl: "http://localhost:9999/api/openpixl/" }).models.list();
  assert.deepEqual(requests.map(({ url }) => url), [
    "https://api.akatan.io/api/openpixl/models",
    "https://akatan.cloud.run/api/openpixl/models",
    "http://localhost:4000/api/openpixl/models",
    "https://api.akatan.io/api/openpixl/models",
    "http://localhost:9999/api/openpixl/models",
  ]);
});

test("update replaces a session's model, entities and config", async () => {
  const updated = { session_id: "sess_1", model: "m", entity_keys: ["luna"], entity_uids: ["u1"], image_config: null, usage: { credits: "0.02" } };
  const requests = mockFetch({ body: updated });
  const result = await client().session.resume("sess_1").update({
    model: "m",
    entities: [{ key: "luna", name: "Luna", type: "character", prompt: "A fox", model: "m" }],
    config: { aspect_ratio: "4:3" },
  });
  assert.equal(result.usage.credits, "0.02");
  assert.equal(requests[0].method, "PATCH");
  assert.equal(requests[0].url, `${BASE}/v1/sessions/sess_1`);
  assert.deepEqual(requests[0].body, {
    model: "m",
    entities: [{ key: "luna", name: "Luna", type: "character", prompt: "A fox", model: "m" }],
    image_config: { aspect_ratio: "4:3" },
  });
});

test("generate sends one image's aspect ratio", async () => {
  const requests = mockFetch({ body: generated });
  await client().session.resume("sess_1").generate("a page", { store: true, aspectRatio: "3:4" });
  assert.deepEqual(requests[0].body, { prompt: "a page", store: true, aspect_ratio: "3:4" });
});
