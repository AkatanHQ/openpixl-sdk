from .client import OpenPixlClient
from .session import OpenPixlError, Session
from .types import GenerateResult, ImageResult, SessionState, UsageResult


class OpenPixl(OpenPixlClient):
    def __init__(self, api_key: str):
        super().__init__(api_key)


__all__ = [
    "OpenPixl",
    "OpenPixlError",
    "Session",
    "GenerateResult",
    "ImageResult",
    "SessionState",
    "UsageResult",
]
