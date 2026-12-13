// Shared by the *.dev.mjs examples: a client for the local API and the optional style of your own.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { extname } from "node:path";
import { fileURLToPath } from "node:url";

// Without a key in the shell, use the one from the backend checkout next to this repository.
const backendEnv = new URL("../../../Akatan_backend/env/development/openpixl.env", import.meta.url);
if (!process.env.OPENPIXL_API_KEY && existsSync(backendEnv)) process.loadEnvFile(backendEnv);

const apiKey = process.env.OPENPIXL_API_KEY;
if (!apiKey) throw new Error("Set OPENPIXL_API_KEY to a development API key.");

const baseUrl = (
  process.env.OPENPIXL_API_BASE_URL ?? "http://localhost:4000/api/openpixl"
).replace(/\/+$/, "");
const hostname = new URL(baseUrl).hostname;
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(hostname)) {
  throw new Error("This example only runs against a local development API.");
}

const sdkRoot = fileURLToPath(new URL("..", import.meta.url));
execFileSync("npm", ["run", "build"], { cwd: sdkRoot, stdio: "inherit" });
const { OpenPixl } = await import("../dist/index.js");

export const openpixl = new OpenPixl({ apiKey, baseUrl });
export const model = process.env.OPENPIXL_MODEL ?? "google/nano-banana-2-lite";
export const run = randomUUID().slice(0, 8);

const MIME_TYPES = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };

/** A file (path relative to this folder) becomes a data URL; a URL is passed on as it is. */
function imageSource(value) {
  if (/^(https?:|data:)/.test(value)) return value;
  const type = MIME_TYPES[extname(value).toLowerCase()];
  if (!type) throw new Error("STYLE_IMAGE must be a PNG, JPEG or WebP file or a URL.");
  return `data:${type};base64,${readFileSync(new URL(value, import.meta.url)).toString("base64")}`;
}

/** The style entity for a picture (file or URL) and/or a description; `undefined` when both are empty. */
export function ownStyle(key, { picture, words }) {
  if (!picture && !words) return undefined;
  return {
    key,
    name: "Style",
    type: "style",
    prompt: words || "The style of the reference picture",
    model,
    ...(picture ? { image: imageSource(picture) } : {}),
  };
}

export async function timed(label, task) {
  const startedAt = Date.now();
  const result = await task();
  console.log(`\n${label} (${((Date.now() - startedAt) / 1000).toFixed(1)}s)`);
  return result;
}

export async function printEntity(key) {
  const entity = await openpixl.entities.get(key);
  console.log(`  ${entity.type} ${entity.key}: ${entity.image?.url ?? "NO IMAGE"}`);
  return entity;
}

export function printScene(name, scene) {
  console.log(`  ${name}: ${scene.image.url}`);
  console.log(`    cost $${scene.usage.cost_usd}, credits ${scene.usage.credits}`);
}

export async function printTotal(session) {
  const state = await session.getState();
  console.log("\nSession total (everything generated for this session):");
  console.log(`  cost $${state.usage?.cost_usd}, credits ${state.usage?.credits}`);
  console.log("\nImage links expire after an hour. Check that the style and characters match.");
}
