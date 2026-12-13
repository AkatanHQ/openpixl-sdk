from __future__ import annotations

from typing import Any, Dict, List, Optional
from urllib.parse import quote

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
        style_key: Optional[str] = None,
        image: Optional[str] = None,
    ) -> Entity:
        """Generate and persist a reusable entity image; this is billable.

        ``style_key`` names a saved style to draw in; without it a new style is generated first.
        ``image`` (styles only) is your own style picture as a public URL or data URL; it is free.
        """
        body = {
            "key": key,
            "name": name,
            "type": type,
            "prompt": prompt,
            "model": model,
            "style_key": style_key,
            "image": image,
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

    def get(self, key: str) -> Entity:
        """Get an entity by its organization-unique key."""
        return self.get_by_key(key)

    def get_by_uid(self, uid: str) -> Entity:
        response = request(
            self._http,
            "GET",
            f"{self._base_url}/v1/entities/{uid}",
            "Failed to get entity",
        )
        return Entity.from_dict(response.json())

    def get_by_key(self, key: str) -> Entity:
        response = request(
            self._http,
            "GET",
            f"{self._base_url}/v1/entities/by-key/{quote(key, safe='')}",
            "Failed to get entity by key",
        )
        return Entity.from_dict(response.json())

    def update(
        self,
        entity_key: str,
        *,
        key: Optional[str] = None,
        name: Optional[str] = None,
        type: Optional[str] = None,
        prompt: Optional[str] = None,
        regenerate_image: bool = False,
        model: Optional[str] = None,
        config: Optional[Dict[str, Any]] = None,
        style_key: Optional[str] = None,
    ) -> Entity:
        """Update an entity by key; image regeneration is explicit and billable."""
        return self.update_by_key(
            entity_key,
            key=key,
            name=name,
            type=type,
            prompt=prompt,
            regenerate_image=regenerate_image,
            model=model,
            config=config,
            style_key=style_key,
        )

    def update_by_uid(
        self,
        uid: str,
        *,
        key: Optional[str] = None,
        name: Optional[str] = None,
        type: Optional[str] = None,
        prompt: Optional[str] = None,
        regenerate_image: bool = False,
        model: Optional[str] = None,
        config: Optional[Dict[str, Any]] = None,
        style_key: Optional[str] = None,
    ) -> Entity:
        """Update entity metadata by UID; image regeneration is explicit and billable."""
        return self._update(
            f"{self._base_url}/v1/entities/{quote(uid, safe='')}",
            key=key,
            name=name,
            type=type,
            prompt=prompt,
            regenerate_image=regenerate_image,
            model=model,
            config=config,
            style_key=style_key,
        )

    def update_by_key(
        self,
        entity_key: str,
        *,
        key: Optional[str] = None,
        name: Optional[str] = None,
        type: Optional[str] = None,
        prompt: Optional[str] = None,
        regenerate_image: bool = False,
        model: Optional[str] = None,
        config: Optional[Dict[str, Any]] = None,
        style_key: Optional[str] = None,
    ) -> Entity:
        """Update entity metadata by its organization-unique key."""
        return self._update(
            f"{self._base_url}/v1/entities/by-key/{quote(entity_key, safe='')}",
            key=key,
            name=name,
            type=type,
            prompt=prompt,
            regenerate_image=regenerate_image,
            model=model,
            config=config,
            style_key=style_key,
        )

    def _update(
        self,
        url: str,
        *,
        key: Optional[str],
        name: Optional[str],
        type: Optional[str],
        prompt: Optional[str],
        regenerate_image: bool,
        model: Optional[str],
        config: Optional[Dict[str, Any]],
        style_key: Optional[str],
    ) -> Entity:
        body = {
            "key": key,
            "name": name,
            "type": type,
            "prompt": prompt,
            "regenerate_image": regenerate_image,
            "model": model,
            "style_key": style_key,
            "image_config": config,
        }
        response = request(
            self._http,
            "PATCH",
            url,
            "Failed to update entity",
            {key: value for key, value in body.items() if value is not None},
        )
        return Entity.from_dict(response.json())

    def delete(self, key: str) -> None:
        """Delete an entity by its organization-unique key."""
        self.delete_by_key(key)

    def delete_by_uid(self, uid: str) -> None:
        request(
            self._http,
            "DELETE",
            f"{self._base_url}/v1/entities/{uid}",
            "Failed to delete entity",
        )

    def delete_by_key(self, key: str) -> None:
        request(
            self._http,
            "DELETE",
            f"{self._base_url}/v1/entities/by-key/{quote(key, safe='')}",
            "Failed to delete entity by key",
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
            "entities": [
                {
                    **{key: value for key, value in entity.items() if key != "config" and value is not None},
                    **({"image_config": entity["config"]} if entity.get("config") is not None else {}),
                }
                for entity in (entities or [])
            ] or None,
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
