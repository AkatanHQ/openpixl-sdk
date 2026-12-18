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
