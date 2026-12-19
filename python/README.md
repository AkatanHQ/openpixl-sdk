# OpenPixl Python SDK

Python client SDK for the OpenPixl image generation API. It mirrors the
[JavaScript SDK](../README.md).

## Installation

The Python package is not published to PyPI yet. From the root of a clone of
the SDK repository, install it with:

```bash
python -m pip install ./python
```

Requires Python 3.9 or newer.

## Usage

```python
import os
from openpixl import OpenPixl

openpixl = OpenPixl(api_key=os.environ["OPENPIXL_API_KEY"])

session = openpixl.session.create(
    model="openai/gpt-image-2.6-flare",
    entities=[{
        "key": "luna",
        "name": "Luna",
        "type": "character",
        "prompt": "A small orange fox wearing a blue scarf, full body",
        "model": "openai/gpt-image-2.5-flare",
        "config": {"aspect_ratio": "1:1", "quality": "low"},
    }],
    config={"aspect_ratio": "1:1", "quality": "low"},
)

# Each call blocks until the image is ready
image1 = session.generate("entity<luna> playing in water")
image2 = session.generate("entity<luna> sleeping on couch")

print(image1.image.url)      # Direct image URL
print(image1.usage.credits)  # Credits (USD) charged, as an exact decimal string e.g. "0.00774"

# Get full session history
state = session.get_state()

# Cleanup
session.destroy()

# Resume an existing session
resumed = openpixl.session.resume("sess_abc123")
image3 = resumed.generate("entity<luna> flying")
```

Keep your API key on your server. Do not ship it in browser or mobile app code.

## How generation works

1. **Style.** Each session has one style image.
2. **Entities.** Every character and background image is generated with the style image as its reference, in parallel.
3. **Scenes.** A scene uses the style image plus the images of the entities named in the prompt with
   `entity<key>`, or all of the session's entities if it names none. Earlier scenes are not used as
   references, so you can generate scenes in parallel.

Anything missing is generated first: the style, an entity's image, an `entity<key>` that does not exist
yet (check your spelling, a typo creates a new entity), or a main subject for a session without entities.
Each of these is a billable image generation.

To choose the style, pass an entity with `"type": "style"` when you create the session. Otherwise one is
derived from your entity descriptions or your first prompt.

To use your own style picture, give the style entity an `image` (a public URL or an image data URL).
It is stored as it is and costs nothing.

## API

| JavaScript | Python |
|------------|--------|
| `new OpenPixl({ apiKey, timeoutMs, maxRetries })` | `OpenPixl(api_key=..., timeout=150, max_retries=2)` |
| `openpixl.entities.create({ name, prompt, model, config })` | `openpixl.entities.create(name=..., prompt=..., model=..., config=...)` |
| `openpixl.entities.get(key)` / `.update(key, options)` / `.delete(key)` | `openpixl.entities.get(key)` / `.update(key, ...)` / `.delete(key)` |
| `openpixl.entities.getByUid(uid)` / `.updateByUid(uid, options)` / `.deleteByUid(uid)` | `openpixl.entities.get_by_uid(uid)` / `.update_by_uid(uid, ...)` / `.delete_by_uid(uid)` |
| `openpixl.entities.list()` / `.getByKey(key)` / `.updateByKey(key, options)` / `.deleteByKey(key)` | `openpixl.entities.list()` / `.get_by_key(key)` / `.update_by_key(key, ...)` / `.delete_by_key(key)` |
| `openpixl.session.create({ model, entityKeys, entityUids, entities, config })` | `openpixl.session.create(model=..., entity_keys=..., entity_uids=..., entities=..., config=...)` |
| `openpixl.session.resume(id)` | `openpixl.session.resume(id)` |
| `openpixl.session.list({ limit })` | `openpixl.session.list(limit=None)` |
| `openpixl.images.list({ limit, before, kind, stored, sessionId })` | `openpixl.images.list(limit=..., before=..., kind=..., stored=..., session_id=...)` |
| `openpixl.images.get(id)` / `.store(id)` / `.delete(id)` | `openpixl.images.get(id)` / `.store(id)` / `.delete(id)` |
| `session.generate(prompt, { entityState, store })` | `session.generate(prompt, entity_state=None, store=None)` |
| `session.addEntity(entity)` | `session.add_entity(entity)` |
| `session.getState()` | `session.get_state()` |
| `session.destroy()` | `session.destroy()` |
| `error.statusCode` / `.code` / `.details` / `.requestId` | `error.status_code` / `.code` / `.details` / `.request_id` |

`generate` returns a `GenerateResult` with `image` (`url`, `width`, `height`), `usage`
(`credits`, `cost_usd`, `latency_ms`), `job_id` and `session_id`. Failed requests raise
`OpenPixlError`, whose `status_code` is the HTTP status. `usage` adds up everything
generated for that call, including any style or entity image that had to be generated first.
`session.get_state().usage` is the total for the whole session.

## Reusable entities

`openpixl.entities.create()` generates and stores an organization-wide entity
image. Characters are drawn alone on a plain white background; backgrounds keep
their scenery. A character or background is drawn in a style: pass `style_key` to
reuse a saved style entity. Without it, `entities.create()` generates a new style
first, which is billed too. Entities created together in `session.create()` share
the session's style. Entity creation is billable, and the
returned `uid` is its public identifier. Keys are unique per organization: duplicates return HTTP
409 and unknown session keys return HTTP 404. Attach it to multiple sessions
with `entity_keys`; the UID can be used as a fallback with `entity_uids`.
Pass one list or the other, not both.
Deleting a session removes only its links, not the reusable entity. Use the
entity's optional `key` in scene prompts as `entity<key>`.

The entity manager defaults to key-based `get(key)`, `update(key, ...)`, and
`delete(key)`. UID fallbacks are `get_by_uid(uid)`, `update_by_uid(uid, ...)`,
and `delete_by_uid(uid)`; explicit key aliases `get_by_key(key)`,
`update_by_key(key, ...)`, and `delete_by_key(key)` are available. Keys resolve
within the organization identified by the API key. Updates change metadata
without changing the image. To regenerate the image, pass
`regenerate_image=True` and a `model`; this is billable.

You can also create entities inside `session.create(entities=[...])`. The
nested objects use the same fields as `entities.create()`, including their own
reference-image `model` and optional `config`. OpenPixl creates them as
organization-wide entities and links them to the new session. Reference-image
creation and each scene generation are billable; duplicate organization keys
return HTTP 409.

## Develop and test

```bash
python -m venv .venv && source .venv/bin/activate
pip install -e ".[test]"
pytest
```

## Publish to PyPI

After the package is released, installation will be:

```bash
pip install openpixl
```

To prepare a release locally:

```bash
cd python
python -m pip install build twine
python -m build
twine upload dist/*
```

## Links

- [SDK repository](https://github.com/AkatanHQ/openpixl-sdk)
- [JavaScript SDK](https://github.com/AkatanHQ/openpixl-sdk)
- [Report an issue](https://github.com/AkatanHQ/openpixl-sdk/issues)
- [Apache-2.0 license](LICENSE)