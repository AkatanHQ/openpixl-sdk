from __future__ import annotations

from typing import Any, Dict, List, Optional

import requests

from .types import GenerateResult, SessionState

REQUEST_TIMEOUT_SECONDS = 130


class OpenPixlError(Exception):
    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code


def request(
    http: requests.Session,
    method: str,
    url: str,
    failure: str,
    json: Optional[Dict[str, Any]] = None,
) -> requests.Response:
    response = http.request(method, url, json=json, timeout=REQUEST_TIMEOUT_SECONDS)
    if not response.ok:
        raise OpenPixlError(response.status_code, f"{failure}: {response.text}")
    return response


class Session:
    """An active session. `generate` blocks until the image is ready."""

    def __init__(self, session_id: str, base_url: str, http: requests.Session):
        self.session_id = session_id
        self._base_url = base_url
        self._http = http

    def generate(self, prompt: str, entity_state: Optional[List[str]] = None) -> GenerateResult:
        """Generate an image. Use `entity<id>` in the prompt to refer to entities."""
        body: Dict[str, Any] = {"prompt": prompt}
        if entity_state:
            body["entity_state"] = entity_state
        response = request(
            self._http,
            "POST",
            f"{self._base_url}/v1/sessions/{self.session_id}/generate",
            "Generation failed",
            body,
        )
        return GenerateResult.from_dict(response.json())

    def add_entity(self, entity: Dict[str, Any]) -> Dict[str, Any]:
        """Add a character, background or style. Earlier generations are kept."""
        response = request(
            self._http,
            "POST",
            f"{self._base_url}/v1/sessions/{self.session_id}/entities",
            "Failed to add entity",
            entity,
        )
        return response.json()

    def get_state(self) -> SessionState:
        """Get the session, including its generation history."""
        response = request(
            self._http,
            "GET",
            f"{self._base_url}/v1/sessions/{self.session_id}",
            "Failed to get session",
        )
        return SessionState.from_dict(response.json())

    def destroy(self) -> None:
        """Delete the session and its history."""
        request(
            self._http,
            "DELETE",
            f"{self._base_url}/v1/sessions/{self.session_id}",
            "Failed to delete session",
        )
