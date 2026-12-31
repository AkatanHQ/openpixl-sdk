# Contributing

Notes for maintainers of the OpenPixl SDKs. User documentation is in [README.md](README.md)
(JavaScript) and [python/README.md](python/README.md) (Python).

# JavaScript SDK

## Which API a key calls

The key's prefix picks the API (`src/constants.ts`), so Akatan's own apps use the SDK exactly as a
customer does:

| Prefix | Issued by | API |
| --- | --- | --- |
| `opx_live_` | production | `https://api.akatan.io/api/openpixl` |
| `opx_test_` | staging (the test backend) | `https://akatan.cloud.run/api/openpixl` |
| `opx_dev_` | a backend on your machine | `http://localhost:4000/api/openpixl` |

A key with another prefix goes to production. `baseUrl` still overrides the choice.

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

## Release

1. Bump `version` in `package.json` (`npm version <x.y.z> --no-git-tag-version`).
2. `npm publish` (builds first through `prepublishOnly`).

# Python SDK

## Develop and test

```bash
python -m venv .venv && source .venv/bin/activate
pip install -e ".[test]"
pytest
```

## Publish to PyPI

Releases are published by the `publish-python.yml` workflow: bump `version` in
`python/pyproject.toml`, then push a `python-v<x.y.z>` tag. To build and upload by hand instead:

```bash
cd python
python -m pip install build twine
python -m build
twine upload dist/*
```
