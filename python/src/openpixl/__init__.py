from typing import Optional

from .client import OpenPixlClient
from ._http import DEFAULT_MAX_RETRIES, DEFAULT_TIMEOUT_SECONDS, OpenPixlError
from .session import Session
from .types import (
    Entity,
    GenerateResult,
    ImageList,
    ImageResult,
    SessionState,
    SessionSummary,
    StorageSummary,
    StoredImage,
    UsageResult,
)


class OpenPixl(OpenPixlClient):
    def __init__(
        self,
        api_key: str,
        base_url: Optional[str] = None,
        timeout: float = DEFAULT_TIMEOUT_SECONDS,
        max_retries: int = DEFAULT_MAX_RETRIES,
    ):
        super().__init__(api_key, base_url, timeout, max_retries)


__all__ = [
    "OpenPixl",
    "OpenPixlError",
    "Session",
    "Entity",
    "GenerateResult",
    "ImageResult",
    "SessionState",
    "UsageResult",
    "ImageList",
    "SessionSummary",
    "StorageSummary",
    "StoredImage",
]
