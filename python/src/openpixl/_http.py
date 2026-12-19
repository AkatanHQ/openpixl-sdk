from __future__ import annotations

import random
import time
from typing import Any, Dict, Optional

import requests

# Longer than the API's own 120-second generation timeout.
DEFAULT_TIMEOUT_SECONDS = 150.0
DEFAULT_MAX_RETRIES = 2

_RETRYABLE_STATUSES = {429, 502, 503, 504}
_MAX_RETRY_DELAY_SECONDS = 60.0


class OpenPixlError(Exception):
    """Raised for every failed request.

    ``status_code`` is the HTTP status, or 0 when no response arrived (``code`` is then ``timeout`` or
    ``network_error``). ``code`` is a machine-readable reason such as ``insufficient_balance`` or ``session_busy``,
    ``details`` any extra detail the API returned, and ``request_id`` the id to give support.
    """

    def __init__(
        self,
        status_code: int,
        message: str,
        code: Optional[str] = None,
        details: Any = None,
        request_id: Optional[str] = None,
    ):
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.details = details
        self.request_id = request_id
        self.retry_after: Optional[float] = None


class HttpClient:
    def __init__(
        self,
        base_url: str,
        api_key: str,
        timeout: float = DEFAULT_TIMEOUT_SECONDS,
        max_retries: int = DEFAULT_MAX_RETRIES,
    ):
        self.base_url = base_url
        self.timeout = timeout
        self.max_retries = max_retries
        self._session = requests.Session()
        self._session.headers.update({"Authorization": f"Bearer {api_key}"})

    def request(
        self,
        method: str,
        path: str,
        failure: str,
        json: Optional[Dict[str, Any]] = None,
        params: Optional[Dict[str, Any]] = None,
        retry: Optional[bool] = None,
    ) -> Any:
        """Sends a request and returns its JSON body (None for 204).

        Reads and deletes (and requests sent with ``retry=True``) are retried after a timeout, a network error,
        429, 502, 503 or 504. Billable requests are never retried: a retry could pay twice.
        """
        if retry is None:
            retry = method in ("GET", "DELETE")
        attempts = max(0, self.max_retries) + 1 if retry else 1
        attempt = 1
        while True:
            try:
                return self._send(method, path, failure, json, params)
            except OpenPixlError as error:
                retryable = error.status_code == 0 or error.status_code in _RETRYABLE_STATUSES
                if not retryable or attempt >= attempts:
                    raise
                time.sleep(_retry_delay(error, attempt))
                attempt += 1

    def _send(
        self,
        method: str,
        path: str,
        failure: str,
        json: Optional[Dict[str, Any]],
        params: Optional[Dict[str, Any]],
    ) -> Any:
        query = {key: _query_value(value) for key, value in (params or {}).items() if value is not None}
        try:
            response = self._session.request(
                method,
                f"{self.base_url}{path}",
                json=json,
                params=query or None,
                timeout=self.timeout,
            )
        except requests.Timeout:
            raise OpenPixlError(0, f"{failure}: no response within {self.timeout:g} seconds", code="timeout") from None
        except requests.ConnectionError as error:
            raise OpenPixlError(0, f"{failure}: {error}", code="network_error") from None

        if not response.ok:
            raise _response_error(response, failure)
        if response.status_code == 204:
            return None
        return response.json()


def _query_value(value: Any) -> Any:
    return ("true" if value else "false") if isinstance(value, bool) else value


def _response_error(response: requests.Response, failure: str) -> OpenPixlError:
    try:
        body = response.json()
    except ValueError:
        body = None
    if not isinstance(body, dict):
        body = {}
    api_error = body.get("error")
    message = api_error if isinstance(api_error, str) else (api_error or {}).get("message") if isinstance(api_error, dict) else None
    error = OpenPixlError(
        response.status_code,
        f"{failure}: {message or response.text or f'HTTP {response.status_code}'}",
        code=body.get("code"),
        details=body.get("details"),
        request_id=body.get("request_id"),
    )
    headers = getattr(response, "headers", None) or {}
    reset = headers.get("X-RateLimit-Reset")
    if response.status_code == 429 and reset is not None:
        try:
            error.retry_after = float(reset)
        except ValueError:
            pass
    return error


def _retry_delay(error: OpenPixlError, attempt: int) -> float:
    """Until the rate-limit window resets for 429, otherwise 0.5 s, 1 s, 2 s… with jitter."""
    base = error.retry_after if error.retry_after is not None else 0.5 * 2 ** (attempt - 1)
    return min(_MAX_RETRY_DELAY_SECONDS, base + random.random() * 0.25)
