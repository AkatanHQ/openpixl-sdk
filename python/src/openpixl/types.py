from __future__ import annotations

from dataclasses import dataclass, field, fields
from typing import Any, Dict, List, Optional, Type, TypeVar

T = TypeVar("T")


def _build(cls: Type[T], data: Dict[str, Any]) -> T:
    names = {f.name for f in fields(cls)}  # type: ignore[arg-type]
    return cls(**{key: value for key, value in data.items() if key in names})


@dataclass
class ImageResult:
    url: str
    width: int
    height: int
    # Resized copies ("thumb" 320 px, "medium" 640 px), when the server has resizing set up.
    variants: Optional[Dict[str, str]] = None
    # The image's id, for `client.images`; absent when the server could not copy the image to storage.
    id: Optional[str] = None
    # Whether the image is kept until deleted; False means it can be fetched for 24 hours.
    stored: Optional[bool] = None
    # When a temporary image stops being available; None for stored images.
    expires_at: Optional[str] = None
    # What keeping this image costs per day, in USD (credits), for stored images.
    storage_usd_per_day: Optional[float] = None


@dataclass
class UsageResult:
    cost_usd: float
    credits: str
    """Credits (USD) charged to the organization owner, as an exact decimal string."""
    latency_ms: int
    user_cost_usd: Optional[float] = None


@dataclass
class SessionUsage:
    """Everything charged in a session, including its style and entity images."""

    cost_usd: float
    credits: str
    user_cost_usd: Optional[float] = None


@dataclass
class Entity:
    uid: str
    key: str
    name: str
    type: str
    prompt: str
    image: Optional[ImageResult]
    created_at: str
    updated_at: str
    usage: Optional[UsageResult] = None
    job_id: Optional[str] = None
    style_uid: Optional[str] = None

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "Entity":
        values = dict(data)
        if values.get("image"):
            values["image"] = _build(ImageResult, values["image"])
        if values.get("usage"):
            values["usage"] = _build(UsageResult, values["usage"])
        return _build(cls, values)


@dataclass
class GenerateResult:
    session_id: str
    image: ImageResult
    usage: UsageResult
    job_id: str

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "GenerateResult":
        return cls(
            session_id=data["session_id"],
            image=_build(ImageResult, data["image"]),
            usage=_build(UsageResult, data["usage"]),
            job_id=data["job_id"],
        )


@dataclass
class SessionState:
    session_id: str
    organization_uid: str
    model: str
    created_at: str
    entity_keys: List[str] = field(default_factory=list)
    entity_uids: List[str] = field(default_factory=list)
    image_config: Optional[Dict[str, Any]] = None
    generations: List[Dict[str, Any]] = field(default_factory=list)
    usage: Optional[SessionUsage] = None

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "SessionState":
        values = dict(data)
        if values.get("usage"):
            values["usage"] = _build(SessionUsage, values["usage"])
        return _build(cls, values)


@dataclass
class SessionSummary:
    """A session in `client.session.list()`, with its generations (prompt, image, credits, created_at)."""

    session_id: str
    organization_uid: str
    model: str
    created_at: str
    entity_keys: List[str] = field(default_factory=list)
    entity_uids: List[str] = field(default_factory=list)
    image_config: Optional[Dict[str, Any]] = None
    last_generated_at: Optional[str] = None
    generations: List[Dict[str, Any]] = field(default_factory=list)

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "SessionSummary":
        return _build(cls, data)


@dataclass
class StoredImage:
    """An image in the organization's storage: a generated scene or an entity's image."""

    id: str
    kind: str
    stored: bool
    width: int
    height: int
    created_at: str
    url: Optional[str] = None
    """A short-lived signed link; None once a temporary image has expired."""
    expires_at: Optional[str] = None
    size_bytes: int = 0
    storage_usd_per_day: Optional[float] = None
    entity_uid: Optional[str] = None
    entity: Optional[Dict[str, Any]] = None
    model: Optional[str] = None
    prompt: Optional[str] = None
    session_id: Optional[str] = None
    session_ids: List[str] = field(default_factory=list)
    job_id: Optional[str] = None
    variants: Optional[Dict[str, str]] = None

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "StoredImage":
        return _build(cls, data)


@dataclass
class StorageSummary:
    store_images: bool
    stored_images: int
    stored_bytes: int
    usd_per_gb_day: float
    estimated_usd_per_day: float
    stored_images_deleted_at: Optional[str] = None
    """Set while the balance is used up: stored images are deleted then unless funds are added."""


@dataclass
class ImageList:
    images: List[StoredImage]
    storage: Optional[StorageSummary]
    next_before: Optional[str] = None
    """Pass as `before` to get the next page; None on the last page."""

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "ImageList":
        storage = data.get("storage")
        return cls(
            images=[StoredImage.from_dict(item) for item in data.get("images", [])],
            storage=_build(StorageSummary, storage) if storage else None,
            next_before=data.get("next_before"),
        )
