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

const session = await openpixl.session.create({
  model: "google/nano-banana-2-lite",
  entities: [
    {
      id: "luna",
      type: "character",
      text: "A small orange fox wearing a blue scarf",
    },
  ],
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

session = openpixl.session.create(
    model="google/nano-banana-2-lite",
    entities=[
        {
            "id": "luna",
            "type": "character",
            "text": "A small orange fox wearing a blue scarf",
        },
    ],
    config={"size": "1024x1024"},
)

scene = session.generate("entity<luna> in a sunny meadow")
print(scene.image.url)
print(f"Charged: ${scene.usage.credits}")

session.destroy()  # Optional: deletes the session and its history.
```

## Sessions

Entities can be defined with text, a public HTTPS image URL, or both. Use
`entity<id>` in prompts to refer to them:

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
| `openpixl.session.create({ model, entities, config })` | `openpixl.session.create(model=..., entities=..., config=...)` |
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

## Links

- [SDK repository](https://github.com/AkatanHQ/openpixl-sdk)
- [Python SDK source and documentation](https://github.com/AkatanHQ/openpixl-sdk/tree/main/python)
- [Report an issue](https://github.com/AkatanHQ/openpixl-sdk/issues)
- [Apache-2.0 license](LICENSE)
