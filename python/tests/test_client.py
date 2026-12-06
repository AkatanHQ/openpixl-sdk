import pytest
import requests

from openpixl import OpenPixl as OpenPixlProduction
from openpixl import OpenPixlError
from openpixl.dev import OpenPixl as OpenPixlDevelopment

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
    for client_class in (OpenPixlProduction, OpenPixlDevelopment):
        calls.responses.extend([FakeResponse(payload={"session_id": "sess_test"}), FakeResponse(payload=GENERATE_RESPONSE)])
        session = client_class(api_key="test-key").session.create(model="test-model")
        session.generate("smoke test")

    assert [(method, url) for method, url, _, _ in calls] == [
        ("POST", "https://api.akatan.io/api/openpixl/v1/sessions"),
        ("POST", "https://api.akatan.io/api/openpixl/v1/sessions/sess_test/generate"),
        ("POST", "http://localhost:4000/api/openpixl/v1/sessions"),
        ("POST", "http://localhost:4000/api/openpixl/v1/sessions/sess_test/generate"),
    ]
    assert {auth for _, _, _, auth in calls} == {"Bearer test-key"}


def test_create_body_and_generate_result(calls):
    calls.responses.extend([FakeResponse(payload={"session_id": "sess_test"}), FakeResponse(payload=GENERATE_RESPONSE)])
    session = OpenPixlProduction("k").session.create(
        model="m",
        entities=[{"id": "luna", "type": "character", "text": "fox"}],
        config={"size": "1024x1024"},
    )
    result = session.generate("entity<luna> outside", entity_state=["wearing a coat"])

    assert calls[0][2] == {
        "model": "m",
        "entities": [{"id": "luna", "type": "character", "text": "fox"}],
        "image_config": {"size": "1024x1024"},
    }
    assert calls[1][2] == {"prompt": "entity<luna> outside", "entity_state": ["wearing a coat"]}
    assert result.image.url == "https://img.test/1.png"
    assert result.usage.credits == "0.00774"
    assert result.job_id == "job_1"


def test_resume_get_state_destroy(calls):
    state = {
        "session_id": "sess_1",
        "organization_id": "org_1",
        "model": "m",
        "entities": [],
        "image_config": None,
        "created_at": "now",
        "generations": [{"prompt": "p"}],
    }
    calls.responses.extend([FakeResponse(payload=state), FakeResponse()])
    session = OpenPixlProduction("k").session.resume("sess_1")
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
        OpenPixlProduction("k").session.create(model="m")
    assert raised.value.status_code == 402
    assert "Failed to create session" in str(raised.value)
