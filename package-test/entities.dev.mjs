import { randomUUID } from "node:crypto";
import { OpenPixl } from "../dist/index.js";

const apiKey = process.env.OPENPIXL_API_KEY;
if (!apiKey) throw new Error("Set OPENPIXL_API_KEY to a development API key.");

const baseUrl = (
  process.env.OPENPIXL_API_BASE_URL ?? "http://localhost:4000/api/openpixl"
).replace(/\/+$/, "");
const hostname = new URL(baseUrl).hostname;
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(hostname)) {
  throw new Error("This example only runs against a local development API.");
}

const openpixl = new OpenPixl({ apiKey, baseUrl });
const entityKey = process.env.OPENPIXL_ENTITY_KEY ?? `luna-${randomUUID()}`;

console.log("This flow makes two billable image generations on the local development API.");

const session = await openpixl.session.create({
  model: "google/nano-banana-2-lite",
  entities: [{
    key: entityKey,
    name: "Luna",
    type: "character",
    prompt: "A small orange fox wearing a blue scarf, full body",
    model: "openai/gpt-image-2.5-flare",
  }],
});

const luna = await openpixl.entities.get(entityKey);
const scene = await session.generate(`entity<${luna.key}> in a sunny meadow`);

console.log("Entity UID:", luna.uid);
console.log("Entity key:", luna.key);
console.log("Session ID:", session.sessionId);
console.log("Scene image:", scene.image.url);
console.log("Scene generation credits:", scene.usage.credits);
