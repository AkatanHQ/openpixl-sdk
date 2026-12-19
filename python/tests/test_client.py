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
    def __init__(self, status_code=200, payload=None, headers=None):
        self.status_code = status_code
        self.ok = status_code < 400
        self._payload = payload if payload is not None else {}
        self.text = str(self._payload)
        self.headers = headers or {}

    def json(self):
        return self._payload


class Calls(list):
    responses: list
    params: list


@pytest.fixture
def calls(monkeypatch):
    recorded = Calls()
    recorded.responses = []

    recorded.params = []

    def fake_request(self, method, url, json=None, params=None, timeout=None):
        recorded.append((method, url, json, self.headers["Authorization"]))
        recorded.params.append(params)
        response = recorded.responses.pop(0)
        if isinstance(response, Exception):
            raise response
        return response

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


@pytest.fixture
def no_sleep(monkeypatch):
    import openpixl._http as http

    monkeypatch.setattr(http.time, "sleep", lambda seconds: None)


def test_generate_sends_store(calls):
    calls.responses.extend([FakeResponse(payload=GENERATE_RESPONSE), FakeResponse(payload=GENERATE_RESPONSE)])
    session = OpenPixl("k").session.resume("sess_1")
    session.generate("p", store=False)
    session.generate("p", entity_state=["wet"], store=True)
    assert calls[0][2] == {"prompt": "p", "store": False}
    assert calls[1][2] == {"prompt": "p", "entity_state": ["wet"], "store": True}


def test_images_list_get_store_delete(calls):
    image = {"id": "img-1", "kind": "scene", "stored": True, "width": 1, "height": 1, "created_at": "now", "extra": 1}
    page = {
        "images": [image],
        "next_before": "img-1",
        "storage": {
            "store_images": True,
            "stored_images": 1,
            "stored_bytes": 10,
            "usd_per_gb_day": 0.0033,
            "estimated_usd_per_day": 0.0,
            "stored_images_deleted_at": None,
        },
    }
    calls.responses.extend([
        FakeResponse(payload=page),
        FakeResponse(payload=image),
        FakeResponse(payload=image),
        FakeResponse(status_code=204),
    ])
    images = OpenPixl("k").images
    listed = images.list(limit=5, stored=False, session_id="sess_1")
    images.get("img-1")
    stored = images.store("img-1")
    assert images.delete("img-1") is None

    assert listed.images[0].id == "img-1" and listed.next_before == "img-1"
    assert listed.storage.stored_images == 1
    assert stored.stored is True
    assert calls.params[0] == {"limit": 5, "stored": "false", "session_id": "sess_1"}
    assert [(method, url.split("/v1/")[1]) for method, url, _, _ in calls] == [
        ("GET", "images"),
        ("GET", "images/img-1"),
        ("POST", "images/img-1/store"),
        ("DELETE", "images/img-1"),
    ]


def test_session_list(calls):
    calls.responses.append(FakeResponse(payload={"sessions": [{
        "session_id": "s", "organization_uid": "o", "model": "m", "created_at": "now", "generations": [],
    }]}))
    sessions = OpenPixl("k").session.list(limit=3)
    assert sessions[0].session_id == "s"
    assert calls.params[0] == {"limit": 3}


def test_error_code_details_and_request_id(calls):
    calls.responses.append(FakeResponse(402, {
        "error": "Insufficient balance. Add funds in the OpenPixl console.",
        "code": "insufficient_balance",
        "details": {"balance": "0.01", "required": "0.048"},
        "request_id": "req_1",
    }))
    with pytest.raises(OpenPixlError) as raised:
        OpenPixl("k").session.resume("s").generate("x")
    error = raised.value
    assert error.code == "insufficient_balance"
    assert error.details == {"balance": "0.01", "required": "0.048"}
    assert error.request_id == "req_1"
    assert str(error) == "Generation failed: Insufficient balance. Add funds in the OpenPixl console."


def test_reads_are_retried(calls, no_sleep):
    calls.responses.extend([
        FakeResponse(503, {"error": "unavailable"}),
        FakeResponse(429, {"error": "Rate limit"}, headers={"X-RateLimit-Reset": "0"}),
        requests.ConnectionError("connection refused"),
        FakeResponse(payload={"entities": []}),
    ])
    assert OpenPixl("k", max_retries=3).entities.list() == []
    assert len(calls) == 4


def test_reads_give_up_after_max_retries(calls, no_sleep):
    calls.responses.extend([FakeResponse(502, {"error": "a"}), FakeResponse(502, {"error": "b"})])
    with pytest.raises(OpenPixlError) as raised:
        OpenPixl("k", max_retries=1).entities.list()
    assert raised.value.status_code == 502 and len(calls) == 2


def test_billable_requests_are_not_retried(calls, no_sleep):
    calls.responses.extend([FakeResponse(503, {"error": "unavailable"}), FakeResponse(payload=GENERATE_RESPONSE)])
    with pytest.raises(OpenPixlError):
        OpenPixl("k").session.resume("s").generate("x")
    assert len(calls) == 1


def test_timeout_has_code(calls, no_sleep):
    calls.responses.append(requests.Timeout("slow"))
    with pytest.raises(OpenPixlError) as raised:
        OpenPixl("k", timeout=5, max_retries=0).session.resume("s").get_state()
    assert raised.value.status_code == 0 and raised.value.code == "timeout"
