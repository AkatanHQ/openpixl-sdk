import assert from "node:assert/strict";
import { OpenPixl as OpenPixlProduction } from "@akatan/openpixl";
import { OpenPixl as OpenPixlDevelopment } from "@akatan/openpixl/dev";

const requests = [];
globalThis.fetch = async (url) => {
  requests.push(String(url));
  return {
    ok: true,
    json: async () => ({ session_id: "sess_test" }),
  };
};

for (const OpenPixlVariant of [OpenPixlProduction, OpenPixlDevelopment]) {
  const session = await new OpenPixlVariant({ apiKey: "test-key" }).session.create({
    model: "test-model",
  });
  await session.generate("smoke test");
}

assert.deepEqual(requests, [
  "https://api.akatan.io/api/openpixl/v1/sessions",
  "https://api.akatan.io/api/openpixl/v1/sessions/sess_test/generate",
  "http://localhost:4000/api/openpixl/v1/sessions",
  "http://localhost:4000/api/openpixl/v1/sessions/sess_test/generate",
]);

console.log("Production and development package endpoints are correct.");
