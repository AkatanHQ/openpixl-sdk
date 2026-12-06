import assert from "node:assert/strict";
import { OpenPixl } from "@akatan/openpixl";

const requests = [];
globalThis.fetch = async (url) => {
  requests.push(String(url));
  return {
    ok: true,
    json: async () => ({ session_id: "sess_test" }),
  };
};

const session = await new OpenPixl({ apiKey: "test-key" }).session.create({
  model: "test-model",
});
await session.generate("smoke test");

assert.deepEqual(requests, [
  "https://api.akatan.io/api/openpixl/v1/sessions",
  "https://api.akatan.io/api/openpixl/v1/sessions/sess_test/generate",
]);

console.log("The SDK uses the hosted production API.");
