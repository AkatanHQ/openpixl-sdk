from __future__ import annotations

from typing import Any, Dict, List, Optional
from urllib.parse import quote

from ._http import DEFAULT_MAX_RETRIES, DEFAULT_TIMEOUT_SECONDS, HttpClient
from .constants import PRODUCTION_API_BASE_URL
from .session import Session
from .types import Entity, ImageList, SessionSummary, StoredImage


class EntityManager:
    def __init__(self, http: HttpClient):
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
        data = self._http.request(
            "POST",
            f"/v1/entities",
            "Failed to create entity",
            {key: value for key, value in body.items() if value is not None},
        )
        return Entity.from_dict(data)

    def list(self) -> List[Entity]:
        data = self._http.request(
            "GET",
            f"/v1/entities",
            "Failed to list entities",
        )
        return [Entity.from_dict(item) for item in data["entities"]]

    def get(self, key: str) -> Entity:
        """Get an entity by its organization-unique key."""
        return self.get_by_key(key)

    def get_by_uid(self, uid: str) -> Entity:
        data = self._http.request(
            "GET",
            f"/v1/entities/{quote(uid, safe='')}",
            "Failed to get entity",
        )
        return Entity.from_dict(data)

    def get_by_key(self, key: str) -> Entity:
        data = self._http.request(
            "GET",
            f"/v1/entities/by-key/{quote(key, safe='')}",
            "Failed to get entity by key",
        )
        return Entity.from_dict(data)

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
            f"/v1/entities/{quote(uid, safe='')}",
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
            f"/v1/entities/by-key/{quote(entity_key, safe='')}",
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
        path: str,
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
        data = self._http.request(
            "PATCH",
            path,
            "Failed to update entity",
            {key: value for key, value in body.items() if value is not None},
        )
        return Entity.from_dict(data)

    def delete(self, key: str) -> None:
        """Delete an entity by its organization-unique key."""
        self.delete_by_key(key)

    def delete_by_uid(self, uid: str) -> None:
        self._http.request(
            "DELETE",
            f"/v1/entities/{quote(uid, safe='')}",
            "Failed to delete entity",
        )

    def delete_by_key(self, key: str) -> None:
        self._http.request(
            "DELETE",
            f"/v1/entities/by-key/{quote(key, safe='')}",
            "Failed to delete entity by key",
        )


class SessionManager:
    def __init__(self, http: HttpClient):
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
        data = self._http.request(
            "POST",
            f"/v1/sessions",
            "Failed to create session",
            {key: value for key, value in body.items() if value is not None},
        )
        return Session(data["session_id"], self._http)

    def list(self, limit: Optional[int] = None) -> List[SessionSummary]:
        """Sessions that have generations, newest first, each with its images."""
        data = self._http.request("GET", "/v1/sessions", "Failed to list sessions", params={"limit": limit})
        return [SessionSummary.from_dict(item) for item in data["sessions"]]

    def resume(self, session_id: str) -> Session:
        """Resume an existing session by ID."""
        return Session(session_id, self._http)


class ImageManager:
    """The organization's images: generated scenes and entity images.

    Temporary images can be fetched for 24 hours; stored ones stay (billed per day) until they are deleted.
    """

    def __init__(self, http: HttpClient):
        self._http = http

    def list(
        self,
        limit: Optional[int] = None,
        before: Optional[str] = None,
        kind: Optional[str] = None,
        stored: Optional[bool] = None,
        session_id: Optional[str] = None,
    ) -> ImageList:
        """Images that can still be fetched, newest first, plus the organization's storage summary.

        Pass ``next_before`` of a page as ``before`` to get the next one.
        """
        data = self._http.request(
            "GET",
            "/v1/images",
            "Failed to list images",
            params={"limit": limit, "before": before, "kind": kind, "stored": stored, "session_id": session_id},
        )
        return ImageList.from_dict(data)

    def get(self, image_id: str) -> StoredImage:
        """One image, with a fresh link."""
        return StoredImage.from_dict(
            self._http.request("GET", f"/v1/images/{quote(image_id, safe='')}", "Failed to get image")
        )

    def store(self, image_id: str) -> StoredImage:
        """Keep a temporary image until it is deleted (billed per day). Only within 24 hours of its generation."""
        return StoredImage.from_dict(
            self._http.request(
                "POST", f"/v1/images/{quote(image_id, safe='')}/store", "Failed to store image", retry=True
            )
        )

    def delete(self, image_id: str) -> None:
        """Delete a scene image now; entity images are deleted with their entity."""
        self._http.request("DELETE", f"/v1/images/{quote(image_id, safe='')}", "Failed to delete image")


class OpenPixlClient:
    def __init__(
        self,
        api_key: str,
        base_url: Optional[str] = None,
        timeout: float = DEFAULT_TIMEOUT_SECONDS,
        max_retries: int = DEFAULT_MAX_RETRIES,
    ):
        """``timeout`` is in seconds (default 150, longer than the API's 120-second generation timeout; a
        generation that times out on the client may still finish and be charged). ``max_retries`` applies to
        reads and deletes only; billable requests are never retried."""
        http = HttpClient((base_url or PRODUCTION_API_BASE_URL).rstrip("/"), api_key, timeout, max_retries)
        self.session = SessionManager(http)
        self.entities = EntityManager(http)
        self.images = ImageManager(http)
