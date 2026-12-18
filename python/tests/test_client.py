import pytest
import requests

from openpixl import OpenPixl
from openpixl import OpenPixlError

GENERATE_RESPONSE = {
    "session_id": "sess_test",
    "image": {"url": "https://img.test/1.png", "width": 1024, "height": 1024},
    "usage": {"cost_usd": 0.01, "credits": "0.00774", "latency_ms": 900, "extra": 1},
    "job_id": "job_1",
}


class FakeResponse:
    def __init__(self, status_code=200, payload=None):
        self.status_code = status_code
        self.ok = status_code < 400
        self._payload = payload if payload is not None else {}
        self.text = str(self._payload)

    def json(self):
        return self._payload


class Calls(list):
    responses: list


@pytest.fixture
def calls(monkeypatch):
    recorded = Calls()
    recorded.responses = []

    def fake_request(self, method, url, json=None, timeout=None):
        recorded.append((method, url, json, self.headers["Authorization"]))
        return recorded.responses.pop(0)

    monkeypatch.setattr(requests.Session, "request", fake_request)
    return recorded


def test_endpoints_and_auth(calls):
    calls.responses.extend([FakeResponse(payload={"session_id": "sess_test"}), FakeResponse(payload=GENERATE_RESPONSE)])
    session = OpenPixl(api_key="test-key").session.create(model="test-model")
    session.generate("smoke test")

    assert [(method, url) for method, url, _, _ in calls] == [
        ("POST", "https://api.akatan.io/api/openpixl/v1/sessions"),
        ("POST", "https://api.akatan.io/api/openpixl/v1/sessions/sess_test/generate"),
    ]
    assert {auth for _, _, _, auth in calls} == {"Bearer test-key"}


def test_create_body_and_generate_result(calls):
    calls.responses.extend([FakeResponse(payload={"session_id": "sess_test"}), FakeResponse(payload=GENERATE_RESPONSE)])
    session = OpenPixl("k").session.create(
        model="m",
        entities=[{
            "key": "luna",
            "name": "Luna",
            "type": "character",
            "prompt": "fox",
            "model": "openai/gpt-image-2.5-flare",
            "config": {"aspect_ratio": "1:1", "quality": "low"},
        }],
        config={"aspect_ratio": "1:1"},
    )
    result = session.generate("entity<luna> outside", entity_state=["wearing a coat"])

    assert calls[0][2] == {
        "model": "m",
        "entities": [{
            "key": "luna",
            "name": "Luna",
            "type": "character",
            "prompt": "fox",
            "model": "openai/gpt-image-2.5-flare",
            "image_config": {"aspect_ratio": "1:1", "quality": "low"},
        }],
        "image_config": {"aspect_ratio": "1:1"},
    }
    assert calls[1][2] == {"prompt": "entity<luna> outside", "entity_state": ["wearing a coat"]}
    assert result.image.url == "https://img.test/1.png"
    assert result.usage.credits == "0.00774"
    assert result.job_id == "job_1"


def test_resume_get_state_destroy(calls):
    state = {
        "session_id": "sess_1",
        "organization_uid": "a66c94e7-cd34-4f8e-a4b5-4fa42f2a48e1",
        "model": "m",
        "image_config": None,
        "created_at": "now",
        "generations": [{"prompt": "p"}],
    }
    calls.responses.extend([FakeResponse(payload=state), FakeResponse()])
    session = OpenPixl("k").session.resume("sess_1")
    loaded = session.get_state()
    session.destroy()

    assert loaded.model == "m" and len(loaded.generations) == 1
    assert [(method, url.rsplit("/", 1)[-1]) for method, url, _, _ in calls] == [
        ("GET", "sess_1"),
        ("DELETE", "sess_1"),
    ]


def test_error_has_status_code(calls):
    calls.responses.append(FakeResponse(402, {"error": "Insufficient balance"}))
    with pytest.raises(OpenPixlError) as raised:
        OpenPixl("k").session.create(model="m")
    assert raised.value.status_code == 402
    assert "Failed to create session" in str(raised.value)


def test_reusable_entity_create_links_by_key_with_uid_fallback(calls):
    payload = {
        "uid": "c13a8c61-80e5-4d46-963e-8cc92be4b955",
        "key": "luna",
        "name": "Luna",
        "type": "character",
        "prompt": "An orange fox",
        "image": {"url": "https://img.test/luna.png", "width": 1024, "height": 1024},
        "created_at": "now",
        "updated_at": "now",
        "usage": {"cost_usd": 0.01, "credits": "0.012", "latency_ms": 900},
        "job_id": "gen_entity",
        "id": 17,
    }
    calls.responses.extend([
        FakeResponse(payload=payload),
        FakeResponse(payload={"session_id": "sess_test", "entity_uids": [payload["uid"]]}),
        FakeResponse(payload={"session_id": "sess_test", "entity_uids": [payload["uid"]]}),
        FakeResponse(payload={"session_id": "sess_test", "entity_uids": [payload["uid"]]}),
    ])
    openpixl = OpenPixl("test-key", base_url="http://localhost:4000/api/openpixl/")
    entity = openpixl.entities.create(
        key="luna",
        name="Luna",
        type="character",
        prompt="An orange fox",
        model="openai/gpt-image-2.5-flare",
        config={"aspect_ratio": "1:1", "quality": "low"},
    )
    session = openpixl.session.create(
        model="google/nano-banana-2-lite",
        entity_keys=[entity.key],
    )
    openpixl.session.create(
        model="google/nano-banana-2-lite",
        entity_uids=[entity.uid],
    )
    session.add_entity(entity.key)

    assert entity.uid == payload["uid"]
    assert not hasattr(entity, "id")
    assert entity.image.url == "https://img.test/luna.png"
    assert entity.usage.credits == "0.012"
    assert calls[0][0:2] == ("POST", "http://localhost:4000/api/openpixl/v1/entities")
    assert calls[0][2]["image_config"] == {"aspect_ratio": "1:1", "quality": "low"}
    assert calls[1][2] == {
        "model": "google/nano-banana-2-lite",
        "entity_keys": ["luna"],
    }
    assert calls[2][2] == {
        "model": "google/nano-banana-2-lite",
        "entity_uids": [payload["uid"]],
    }
    assert calls[3][2] == {"entity_key": "luna"}


def test_entity_update_metadata_and_explicit_image_regeneration(calls):
    uid = "c13a8c61-80e5-4d46-963e-8cc92be4b955"
    payload = {
        "uid": uid,
        "key": "luna",
        "name": "Luna the Fox",
        "type": "character",
        "prompt": "A red fox",
        "image": None,
        "created_at": "now",
        "updated_at": "now",
    }
    calls.responses.extend([FakeResponse(payload=payload), FakeResponse(payload=payload)])
    entities = OpenPixl("test-key", base_url="http://localhost:4000/api/openpixl").entities

    entities.update_by_uid(uid, name="Luna the Fox", prompt="A red fox")
    entities.update_by_uid(
        uid,
        prompt="A red fox",
        regenerate_image=True,
        model="openai/gpt-image-2.5-flare",
        config={"aspect_ratio": "1:1", "quality": "low"},
    )

    assert [(method, url) for method, url, _, _ in calls] == [
        ("PATCH", f"http://localhost:4000/api/openpixl/v1/entities/{uid}"),
        ("PATCH", f"http://localhost:4000/api/openpixl/v1/entities/{uid}"),
    ]
    assert calls[0][2] == {
        "name": "Luna the Fox",
        "prompt": "A red fox",
        "regenerate_image": False,
    }
    assert calls[1][2] == {
        "prompt": "A red fox",
        "regenerate_image": True,
        "model": "openai/gpt-image-2.5-flare",
        "image_config": {"aspect_ratio": "1:1", "quality": "low"},
    }


def test_entity_key_is_default_for_get_update_delete_and_uid_remains_secondary(calls):
    payload = {
        "uid": "c13a8c61-80e5-4d46-963e-8cc92be4b955",
        "key": "luna",
        "name": "Luna",
        "type": "character",
        "prompt": "An orange fox",
        "image": None,
        "created_at": "now",
        "updated_at": "now",
    }
    calls.responses.extend([
        FakeResponse(payload=payload),
        FakeResponse(payload=payload),
        FakeResponse(payload=payload),
        FakeResponse(payload=payload),
        FakeResponse(payload=payload),
        FakeResponse(),
        FakeResponse(),
        FakeResponse(),
    ])
    entities = OpenPixl("test-key", base_url="http://localhost:4000/api/openpixl").entities

    assert entities.get("luna").uid == payload["uid"]
    assert entities.get_by_key("luna").uid == payload["uid"]
    assert entities.get_by_uid(payload["uid"]).uid == payload["uid"]
    entities.update("luna", name="Luna")
    entities.update_by_uid(payload["uid"], name="Luna")
    entities.delete("luna")
    entities.delete_by_uid(payload["uid"])
    entities.delete_by_key("luna")

    assert [(method, url) for method, url, _, _ in calls] == [
        ("GET", "http://localhost:4000/api/openpixl/v1/entities/by-key/luna"),
        ("GET", "http://localhost:4000/api/openpixl/v1/entities/by-key/luna"),
        ("GET", f"http://localhost:4000/api/openpixl/v1/entities/{payload['uid']}"),
        ("PATCH", "http://localhost:4000/api/openpixl/v1/entities/by-key/luna"),
        ("PATCH", f"http://localhost:4000/api/openpixl/v1/entities/{payload['uid']}"),
        ("DELETE", "http://localhost:4000/api/openpixl/v1/entities/by-key/luna"),
        ("DELETE", f"http://localhost:4000/api/openpixl/v1/entities/{payload['uid']}"),
        ("DELETE", "http://localhost:4000/api/openpixl/v1/entities/by-key/luna"),
    ]
    assert calls[3][2] == {"name": "Luna", "regenerate_image": False}


def test_style_key_is_sent_and_session_total_is_returned(calls):
    entity = {
        "uid": "u",
        "key": "milo",
        "name": "Milo",
        "type": "character",
        "prompt": "An owl",
        "image": None,
        "style_uid": "s",
        "created_at": "now",
        "updated_at": "now",
    }
    state = {
        "session_id": "sess_1",
        "organization_uid": "o",
        "model": "m",
        "created_at": "now",
        "usage": {"cost_usd": 0.04, "user_cost_usd": 0.048, "credits": "0.048"},
    }
    calls.responses.extend([FakeResponse(payload=entity), FakeResponse(payload=entity), FakeResponse(payload=state)])
    openpixl = OpenPixl("k")
    created = openpixl.entities.create(name="Milo", prompt="An owl", model="m", style_key="watercolor")
    openpixl.entities.update("milo", regenerate_image=True, model="m", style_key="ink")
    total = openpixl.session.resume("sess_1").get_state().usage

    assert created.style_uid == "s"
    assert calls[0][2]["style_key"] == "watercolor"
    assert calls[1][2]["style_key"] == "ink"
    assert total.credits == "0.048"
