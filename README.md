# @akatan/openpixl

Official JavaScript/TypeScript SDK for the OpenPixl image generation API. Create
sessions with reusable characters, backgrounds and styles, then generate scenes
that build on the session's visual history.

- Persistent sessions and resumable generation history
- Multiple image models through one API
- Character, background and style references
- TypeScript declarations included
- Apache-2.0 licensed

## Install

```bash
npm install @akatan/openpixl
```

Requires Node.js 18 or newer.

The Python SDK is in the [Python SDK directory](https://github.com/AkatanHQ/openpixl-sdk/tree/main/python).
It is not published to PyPI yet. From the root of a clone, install it with:

```bash
python -m pip install ./python
```

## Quick start

Create an API key in the OpenPixl console and keep it on your server. Set it as
an environment variable; do not put it in browser or mobile-app code.

```bash
export OPENPIXL_API_KEY="your-api-key"
```

```javascript
import { OpenPixl } from "@akatan/openpixl";

const apiKey = process.env.OPENPIXL_API_KEY;
if (!apiKey) throw new Error("Set OPENPIXL_API_KEY first");

const openpixl = new OpenPixl({ apiKey });

const luna = await openpixl.entities.create({
  key: "luna",
  name: "Luna",
  type: "character",
  prompt: "A small orange fox wearing a blue scarf, full body",
  model: "openai/gpt-image-2.5-flare",
  config: { size: "1024x1024", quality: "low" },
});

const session = await openpixl.session.create({
  model: "google/nano-banana-2-lite",
  entityKeys: ["luna"],
  config: { size: "1024x1024" },
});

const scene = await session.generate("entity<luna> in a sunny meadow");
console.log(scene.image.url);
console.log(`Charged: $${scene.usage.credits}`);

await session.destroy(); // Optional: deletes the session and its history.
```

The Python SDK uses the same API. Install it from the repository as described
above:

```python
import os
from openpixl import OpenPixl

openpixl = OpenPixl(api_key=os.environ["OPENPIXL_API_KEY"])

luna = openpixl.entities.create(
    key="luna",
    name="Luna",
    type="character",
    prompt="A small orange fox wearing a blue scarf, full body",
    model="openai/gpt-image-2.5-flare",
    config={"size": "1024x1024", "quality": "low"},
)

session = openpixl.session.create(
    model="google/nano-banana-2-lite",
    entity_keys=["luna"],
    config={"size": "1024x1024"},
)

scene = session.generate("entity<luna> in a sunny meadow")
print(scene.image.url)
print(f"Charged: ${scene.usage.credits}")

session.destroy()  # Optional: deletes the session and its history.
```

## Reusable entities

`entities.create()` generates and stores an organization-wide entity image.
OpenPixl appends "make everything else transparent in the background." to the
image prompt and stores the result with transparency-preserving PNG encoding.
Entity image creation is a billable generation. The returned `uid` is the
public identifier; the database ID is never exposed. An optional `key` is a
readable prompt alias and is unique within the organization. Reusing a key in
the same organization returns HTTP 409; linking an unknown key returns HTTP 404.

Attach the entity to any number of sessions with `entityKeys` (Python:
`entity_keys`). `entityUids` / `entity_uids` remains available as a fallback;
pass one list or the other, not both.
Session deletion only removes the links; the reusable entity remains in the
organization library. The entity's `key` is used in scene prompts as
`entity<key>`.

```javascript
const luna = await openpixl.entities.create({
  key: "luna",
  name: "Luna",
  type: "character",
  prompt: "An orange fox wearing a blue scarf",
  model: "openai/gpt-image-2.5-flare",
});

const first = await openpixl.session.create({
  model: "google/nano-banana-2-lite",
  entityKeys: [luna.key],
});
const second = await openpixl.session.create({
  model: "google/nano-banana-2-lite",
  entityKeys: [luna.key],
});
```

The SDK also provides `openpixl.entities.list()`, `.get(key)`,
`.update(key, options)`, and `.delete(key)` as the default entity operations.
These use the organization-unique key in the organization identified by the API
key. For UID fallback, use `.getByUid(uid)`, `.updateByUid(uid, options)`, and
`.deleteByUid(uid)`; explicit key aliases `.getByKey(key)`,
`.updateByKey(key, options)`, and `.deleteByKey(key)` are also available.
Metadata updates are not billable and do not replace the stored image. To
regenerate it, pass `regenerateImage: true` and a `model`; this creates a new
billable reference image. Linked sessions continue to use the entity and see
its latest values:

```javascript
await openpixl.entities.update("luna", {
  name: "Luna the Fox",
  prompt: "A small orange fox wearing a green scarf, full body",
});

await openpixl.entities.update("luna", {
  prompt: "A small orange fox wearing a green scarf, full body",
  regenerateImage: true,
  model: "openai/gpt-image-2.5-flare",
});
```

Changing `key` keeps the entity UID and session links unchanged, but use the
new key in prompts. Deleting an entity unlinks it from sessions and deletes its
stored image when no other entity uses it.

Legacy session-only entities can still be passed as `entities` to
`session.create()` or `session.addEntity()`. For reusable entities, create them
once and pass their keys (or UIDs as a fallback).

## Sessions

For backwards compatibility, session-only entities can still be defined with
text, a public HTTPS image URL, or both. Use `entity<id>` in prompts to refer to
them:

```javascript
const session = await openpixl.session.create({
  model: "google/nano-banana-2-lite",
  entities: [
    { id: "luna", type: "character", text: "An orange fox in a blue scarf" },
    { id: "forest", type: "background", text: "A misty pine forest" },
    { id: "watercolor", type: "style", text: "Soft watercolor illustration" },
  ],
  config: { size: "1024x1024", quality: "high" },
});

const first = await session.generate(
  "entity<luna> explores entity<forest> in entity<watercolor>"
);
const second = await session.generate(
  "entity<luna> finds a lantern in entity<forest>"
);
```

Each `generate` call waits for the image to finish. Calls made in sequence can
use the session's earlier images as visual context. Generation charges the
organization's OpenPixl balance.

### Resume a session

Store the session ID in your application database to continue later:

```javascript
const resumed = openpixl.session.resume("sess_existing_id");
const nextScene = await resumed.generate("entity<luna> beside a campfire");
```

## API reference

| JavaScript/TypeScript | Python |
|---|---|
| `new OpenPixl({ apiKey })` | `OpenPixl(api_key=...)` |
| `openpixl.entities.create({ name, type, prompt, model, config })` | `openpixl.entities.create(name=..., prompt=..., model=..., config=...)` |
| `openpixl.entities.get(key)` / `.update(key, options)` / `.delete(key)` | `openpixl.entities.get(key)` / `.update(key, ...)` / `.delete(key)` |
| `openpixl.entities.getByUid(uid)` / `.updateByUid(uid, options)` / `.deleteByUid(uid)` | `openpixl.entities.get_by_uid(uid)` / `.update_by_uid(uid, ...)` / `.delete_by_uid(uid)` |
| `openpixl.entities.list()` / `.getByKey(key)` / `.updateByKey(key, options)` / `.deleteByKey(key)` | `openpixl.entities.list()` / `.get_by_key(key)` / `.update_by_key(key, ...)` / `.delete_by_key(key)` |
| `openpixl.session.create({ model, entityKeys, entityUids, entities, config })` | `openpixl.session.create(model=..., entity_keys=..., entity_uids=..., entities=..., config=...)` |
| `openpixl.session.resume(sessionId)` | `openpixl.session.resume(session_id)` |
| `session.generate(prompt, entityState?)` | `session.generate(prompt, entity_state=None)` |
| `session.addEntity(entity)` | `session.add_entity(entity)` |
| `session.getState()` | `session.get_state()` |
| `session.destroy()` | `session.destroy()` |

`generate` returns a result with `image.url`, `image.width`, `image.height`,
`usage.credits`, `usage.latency_ms`, `job_id`, and `session_id`. The `credits`
value is a decimal string representing the USD amount charged.

Failed requests throw `OpenPixlError`. Read `error.statusCode` in JavaScript or
`error.status_code` in Python for the HTTP status.

## Production smoke test

From the SDK repository root, set a server-side API key and run:

```bash
export OPENPIXL_API_KEY="your-api-key"
npm run test:production
```

This live test creates a session, generates one low-quality image using the
hosted API, prints the result and charge, then destroys the session. Image
generation uses your organization's balance.

## Development entity test

With the backend running locally, `GCS_BUCKET_NAME` and `OPENROUTER_API_KEY`
configured, run this against a development API key. It creates one reusable
entity, links it to two sessions, generates a scene, and cleans up by default.
The entity creation and scene generation are both billable:

```bash
export OPENPIXL_API_KEY="your-development-api-key"
export OPENPIXL_API_BASE_URL="http://localhost:4000/api/openpixl"
npm run test:entities -- --confirm-paid
```

Add `--keep` to leave the entity and sessions for inspection. The script blocks
the production API host and requires `--allow-remote` for a non-local staging
host.

### Simple local flow

For the basic create-entity, create-session, and generate-scene flow, run:

```bash
export OPENPIXL_API_KEY="your-development-api-key"
export OPENPIXL_API_BASE_URL="http://localhost:4000/api/openpixl"
npm run dev:entities
```

This leaves the entity and session in development for inspection. The default
entity key is `luna`; set `OPENPIXL_ENTITY_KEY` to use a different key if you
run it again. It makes two billable image generations and refuses non-local
API hosts.

## Links

- [SDK repository](https://github.com/AkatanHQ/openpixl-sdk)
- [Python SDK source and documentation](https://github.com/AkatanHQ/openpixl-sdk/tree/main/python)
- [Report an issue](https://github.com/AkatanHQ/openpixl-sdk/issues)
- [Apache-2.0 license](LICENSE)
