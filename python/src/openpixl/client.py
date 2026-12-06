from __future__ import annotations

from typing import Any, Dict, List, Optional

import requests

from .constants import PRODUCTION_API_BASE_URL
from .session import Session, request


class SessionManager:
    def __init__(self, base_url: str, http: requests.Session):
        self._base_url = base_url
        self._http = http

    def create(
        self,
        model: str,
        entities: Optional[List[Dict[str, Any]]] = None,
        config: Optional[Dict[str, Any]] = None,
    ) -> Session:
        """Create a session with a model, entities and image config."""
        body = {"model": model, "entities": entities, "image_config": config}
        response = request(
            self._http,
            "POST",
            f"{self._base_url}/v1/sessions",
            "Failed to create session",
            {key: value for key, value in body.items() if value is not None},
        )
        return Session(response.json()["session_id"], self._base_url, self._http)

    def resume(self, session_id: str) -> Session:
        """Resume an existing session by ID."""
        return Session(session_id, self._base_url, self._http)


class OpenPixlClient:
    def __init__(self, api_key: str):
        http = requests.Session()
        http.headers.update({"Authorization": f"Bearer {api_key}"})
        self.session = SessionManager(PRODUCTION_API_BASE_URL, http)
