from __future__ import annotations

from typing import Any, Dict, List, Optional
from urllib.parse import quote

from ._http import HttpClient, OpenPixlError
from .types import Entity, GenerateResult, SessionState

__all__ = ["OpenPixlError", "Session"]


class Session:
    """An active session. `generate` blocks until the image is ready."""

    def __init__(self, session_id: str, http: HttpClient):
        self.session_id = session_id
        self._http = http

    @property
    def _path(self) -> str:
        return f"/v1/sessions/{quote(self.session_id, safe='')}"

    def generate(
        self,
        prompt: str,
        entity_state: Optional[List[str]] = None,
        store: Optional[bool] = None,
    ) -> GenerateResult:
        """Generate an image. Use `entity<key>` to refer to saved entities.

        ``store=True`` keeps the image until it is deleted (billed per day while stored), ``store=False`` only for
        24 hours; without it the organization's default applies. This is billable and never retried automatically.
        """
        body: Dict[str, Any] = {"prompt": prompt}
        if entity_state:
            body["entity_state"] = entity_state
        if store is not None:
            body["store"] = store
        return GenerateResult.from_dict(self._http.request("POST", f"{self._path}/generate", "Generation failed", body))

    def add_entity(self, entity: Any) -> Dict[str, Any]:
        """Attach a saved entity by key (or UID fallback)."""
        body = {"entity_key": entity} if isinstance(entity, str) else entity
        if isinstance(entity, Entity):
            body = {"entity_key": entity.key}
        if isinstance(entity, dict) and entity.get("key"):
            body = {"entity_key": entity["key"]}
        elif isinstance(entity, dict) and entity.get("uid"):
            body = {"entity_uid": entity["uid"]}
        return self._http.request("POST", f"{self._path}/entities", "Failed to add entity", body)

    def get_state(self) -> SessionState:
        """Get the session, including its generation history."""
        return SessionState.from_dict(self._http.request("GET", self._path, "Failed to get session"))

    def destroy(self) -> None:
        """Delete the session and its history."""
        self._http.request("DELETE", self._path, "Failed to delete session")
