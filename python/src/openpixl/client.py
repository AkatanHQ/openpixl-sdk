from __future__ import annotations

from typing import Any, Dict, List, Optional

import requests

from .constants import PRODUCTION_API_BASE_URL
from .session import Session, request
from .types import Entity


class EntityManager:
    def __init__(self, base_url: str, http: requests.Session):
        self._base_url = base_url
        self._http = http

    def create(
        self,
        name: str,
        prompt: str,
        model: str,
        type: str = "character",
        key: Optional[str] = None,
        config: Optional[Dict[str, Any]] = None,
    ) -> Entity:
        """Generate and persist a reusable entity image; this is billable."""
        body = {
            "key": key,
            "name": name,
            "type": type,
            "prompt": prompt,
            "model": model,
            "image_config": config,
        }
        response = request(
            self._http,
            "POST",
            f"{self._base_url}/v1/entities",
            "Failed to create entity",
            {key: value for key, value in body.items() if value is not None},
        )
        return Entity.from_dict(response.json())

    def list(self) -> List[Entity]:
        response = request(
            self._http,
            "GET",
            f"{self._base_url}/v1/entities",
            "Failed to list entities",
        )
        return [Entity.from_dict(item) for item in response.json()["entities"]]

    def get(self, uid: str) -> Entity:
        response = request(
            self._http,
            "GET",
            f"{self._base_url}/v1/entities/{uid}",
            "Failed to get entity",
        )
        return Entity.from_dict(response.json())

    def delete(self, uid: str) -> None:
        request(
            self._http,
            "DELETE",
            f"{self._base_url}/v1/entities/{uid}",
            "Failed to delete entity",
        )


class SessionManager:
    def __init__(self, base_url: str, http: requests.Session):
        self._base_url = base_url
        self._http = http

    def create(
        self,
        model: str,
        entities: Optional[List[Dict[str, Any]]] = None,
        config: Optional[Dict[str, Any]] = None,
        entity_uids: Optional[List[str]] = None,
        entity_keys: Optional[List[str]] = None,
    ) -> Session:
        """Create a session with saved entity keys or fallback UIDs."""
        body = {
            "model": model,
            "entities": entities,
            "entity_uids": entity_uids,
            "entity_keys": entity_keys,
            "image_config": config,
        }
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
    def __init__(self, api_key: str, base_url: Optional[str] = None):
        http = requests.Session()
        http.headers.update({"Authorization": f"Bearer {api_key}"})
        api_base_url = (base_url or PRODUCTION_API_BASE_URL).rstrip("/")
        self.session = SessionManager(api_base_url, http)
        self.entities = EntityManager(api_base_url, http)
