# @akatan/openpixl

Official JavaScript/TypeScript SDK for the OpenPixl image generation API. Create
sessions with reusable characters, backgrounds and styles, then generate scenes
that stay consistent with them.

- Persistent sessions and resumable generation history
- Multiple image models through one API
- Character, background and style references
- TypeScript declarations included
- Apache-2.0 licensed

## How generation works

1. **Style.** Each session has one style image.
2. **Entities.** Every character and background image is generated with the style image as its reference, in parallel.
3. **Scenes.** A scene uses the style image plus the images of the entities named in the prompt with
   `entity<key>`, or all of the session's entities if it names none. Earlier scenes are not used as
   references, so you can generate scenes in parallel.

Anything missing is generated first: the style, an entity's image, an `entity<key>` that does not exist
yet (check your spelling, a typo creates a new entity), or a main subject for a session without entities.
Each of these is a billable image generation.

To choose the style, pass an entity with `type: "style"` when you create the session. Otherwise one is
derived from your entity descriptions or your first prompt.

To use your own style picture, give the style entity an `image` (a public URL or an image data URL).
It is stored as it is and costs nothing.

```javascript
const session = await openpixl.session.create({
  model: "google/nano-banana-2-lite",
  entities: [
    {
      key: "watercolor",
      name: "Watercolor",
      type: "style",
      prompt: "Soft watercolor children's book illustration with thin ink outlines",
      model: "google/nano-banana-2-lite",
    },
    {
      key: "luna",
      name: "Luna",
      type: "character",
      prompt: "A small orange fox wearing a blue scarf, full body",
      model: "google/nano-banana-2-lite",
    },
  ],
});

const [meadow, forest] = await Promise.all([
  session.generate("entity<luna> in a sunny meadow"),
  session.generate("entity<luna> walking through a forest"),
]);
```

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

const session = await openpixl.session.create({
  model: "google/nano-banana-2-lite",
  entities: [{
    key: "luna",
    name: "Luna",
    type: "character",
    prompt: "A small orange fox wearing a blue scarf, full body",
    model: "openai/gpt-image-2.5-flare",
    config: { aspect_ratio: "1:1", quality: "low" },
  }],
  config: { aspect_ratio: "1:1" },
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

session = openpixl.session.create(
    model="google/nano-banana-2-lite",
    entities=[{
        "key": "luna",
        "name": "Luna",
        "type": "character",
        "prompt": "A small orange fox wearing a blue scarf, full body",
        "model": "openai/gpt-image-2.5-flare",
        "config": {"aspect_ratio": "1:1", "quality": "low"},
    }],
    config={"aspect_ratio": "1:1"},
)

scene = session.generate("entity<luna> in a sunny meadow")
print(scene.image.url)
print(f"Charged: ${scene.usage.credits}")

session.destroy()  # Optional: deletes the session and its history.
```

## Reusable entities

`entities.create()` generates and stores an organization-wide entity image.
Characters are drawn alone on a plain white background; backgrounds keep their
scenery. Images are stored as PNG. A character or background is drawn in a style:
pass `styleKey` (Python: `style_key`) to reuse a saved style entity. Without it,
`entities.create()` generates a new style first, which is billed too. Entities
created together in `session.create()` share the session's style.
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

For a one-call flow, pass the same creation options inside
`session.create({ entities: [...] })`. OpenPixl creates each reusable entity,
then links it to the new session. Each nested entity has its own image model
and optional image config; the top-level session model controls scene
generation. Reference-image creation is billable, as is each scene generation.
The key must be new in the organization; a duplicate returns HTTP 409.

```javascript
const session = await openpixl.session.create({
  model: "google/nano-banana-2-lite",
  entities: [{
    key: "luna",
    name: "Luna",
    type: "character",
    prompt: "An orange fox wearing a blue scarf",
    model: "openai/gpt-image-2.5-flare",
  }],
});

// Later sessions can link the same organization entity by key.
const anotherSession = await openpixl.session.create({
  model: "google/nano-banana-2-lite",
  entityKeys: ["luna"],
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

Reuse one style across standalone entities:

```javascript
await openpixl.entities.create({
  key: "watercolor",
  name: "Watercolor",
  type: "style",
  prompt: "Soft watercolor illustration with thin ink outlines",
  model: "google/nano-banana-2-lite",
});
await openpixl.entities.create({
  key: "milo",
  name: "Milo",
  prompt: "A round grey owl with big glasses, full body",
  model: "google/nano-banana-2-lite",
  styleKey: "watercolor",
});
```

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

## Sessions

All entities are organization-wide records. Create them with `entities.create`
or as nested `entities` in `session.create`; attach existing entities with
`entityKeys` / `entityUids`. `session.addEntity()` only accepts a saved
entity key or UID. Each `generate` call waits for the image to finish; calls
can run in parallel. The first call of a session takes longer if a style or
entity has to be generated. Generation charges the organization's OpenPixl balance.

### Resume a session

Store the session ID in your application database to continue later:

```javascript
const resumed = openpixl.session.resume("sess_existing_id");
const nextScene = await resumed.generate("entity<luna> beside a campfire");
```

## API reference

| JavaScript/TypeScript | Python |
|---|---|
| `new OpenPixl({ apiKey, timeoutMs, maxRetries })` | `OpenPixl(api_key=..., timeout=150, max_retries=2)` |
| `openpixl.entities.create({ name, type, prompt, model, config })` | `openpixl.entities.create(name=..., prompt=..., model=..., config=...)` |
| `openpixl.entities.get(key)` / `.update(key, options)` / `.delete(key)` | `openpixl.entities.get(key)` / `.update(key, ...)` / `.delete(key)` |
| `openpixl.entities.getByUid(uid)` / `.updateByUid(uid, options)` / `.deleteByUid(uid)` | `openpixl.entities.get_by_uid(uid)` / `.update_by_uid(uid, ...)` / `.delete_by_uid(uid)` |
| `openpixl.entities.list()` / `.getByKey(key)` / `.updateByKey(key, options)` / `.deleteByKey(key)` | `openpixl.entities.list()` / `.get_by_key(key)` / `.update_by_key(key, ...)` / `.delete_by_key(key)` |
| `openpixl.session.create({ model, entityKeys, entityUids, entities, config })` | `openpixl.session.create(model=..., entity_keys=..., entity_uids=..., entities=..., config=...)` |
| `openpixl.session.resume(sessionId)` | `openpixl.session.resume(session_id)` |
| `openpixl.session.list({ limit })` | `openpixl.session.list(limit=None)` |
| `openpixl.images.list({ limit, before, kind, stored, sessionId })` | `openpixl.images.list(limit=..., before=..., kind=..., stored=..., session_id=...)` |
| `openpixl.images.get(id)` / `.store(id)` / `.delete(id)` | `openpixl.images.get(id)` / `.store(id)` / `.delete(id)` |
| `session.generate(prompt, { entityState, store })` | `session.generate(prompt, entity_state=None, store=None)` |
| `session.addEntity(entity)` | `session.add_entity(entity)` |
| `session.getState()` | `session.get_state()` |
| `session.destroy()` | `session.destroy()` |

`generate` returns a result with `image.url`, `image.width`, `image.height`,
optional `image.variants` (`thumb` and `medium` resized copies),
`usage.credits`, `usage.latency_ms`, `job_id`, and `session_id`. The `credits`
value is a decimal string representing the USD amount charged.
`usage` adds up everything generated for that call. A session's total, including its style and
entity images, is in `usage` of `getState()` (Python: `get_state().usage`).

Failed requests throw `OpenPixlError` with:

- `statusCode` (Python: `status_code`): the HTTP status, or 0 when no response arrived.
- `code`: a machine-readable reason when there is one, for example `insufficient_balance` (402: the balance,
  minus what generations that are still running have reserved, does not cover the estimate; `details` has
  `balance`, `required` and `reserved`), `session_busy` (409: another request is still creating the session's
  references; try again), `timeout` or `network_error`.
- `details` and `requestId` (Python: `request_id`): give the request id to support.

Reads and deletes are retried up to `maxRetries` times (default 2) after a timeout, a network error, 429
(after the rate-limit window resets), 502, 503 or 504. Generations and entity images are billable and are
never retried. Requests time out after 150 seconds by default, longer than the API's own 120-second limit;
a generation that times out on the client can still finish and be charged.

`store: true` keeps a generated image until you delete it (billed per day while stored) and `store: false`
keeps it for 24 hours; without it the organization's default (set in the console) applies. Within those 24
hours `images.store(id)` still keeps a temporary image. `image.id`, `image.stored` and `image.expires_at` say
which applies.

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

With the backend running locally, R2 and `OPENROUTER_API_KEY`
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

For the basic create-entity, create-session, and generate-scene flow, run this
script directly from the SDK root:

```bash
export OPENPIXL_API_KEY="your-development-api-key"
export OPENPIXL_API_BASE_URL="http://localhost:4000/api/openpixl"
node ./test-scripts/entities.dev.mjs
```

The script builds the SDK first, then leaves the entity and session in
development for inspection. It uses a unique `luna-<uuid>` key by default;
set `OPENPIXL_ENTITY_KEY` to an unused key if you want to choose one. It makes
two billable image generations and refuses non-local API hosts.

### Style, entity and scene flow

Two examples of the same flow:

```bash
export OPENPIXL_API_KEY="your-development-api-key"
node ./test-scripts/flow.dev.mjs      # everything in one session.create() call
node ./test-scripts/separate.dev.mjs  # style, entities, session and scenes one by one
```

Both make billable image generations and refuse non-local API hosts. To use your own style,
set `STYLE_IMAGE` (a file or URL) or `STYLE_WORDS` at the top of the script; leave both empty
to have a style generated. `OPENPIXL_MODEL` sets the model.

## Links

- [SDK repository](https://github.com/AkatanHQ/openpixl-sdk)
- [Python SDK source and documentation](https://github.com/AkatanHQ/openpixl-sdk/tree/main/python)
- [Report an issue](https://github.com/AkatanHQ/openpixl-sdk/issues)
- [Apache-2.0 license](LICENSE)
