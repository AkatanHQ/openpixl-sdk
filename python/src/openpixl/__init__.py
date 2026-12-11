from typing import Optional

from .client import OpenPixlClient
from .session import OpenPixlError, Session
from .types import Entity, GenerateResult, ImageResult, SessionState, UsageResult


class OpenPixl(OpenPixlClient):
    def __init__(self, api_key: str, base_url: Optional[str] = None):
        super().__init__(api_key, base_url)


__all__ = [
    "OpenPixl",
    "OpenPixlError",
    "Session",
    "Entity",
    "GenerateResult",
    "ImageResult",
    "SessionState",
    "UsageResult",
]
