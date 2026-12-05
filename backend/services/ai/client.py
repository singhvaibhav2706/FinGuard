"""Talks to the LLM provider. The ONLY module that knows about API keys and HTTP details.

Both Google Gemini and OpenRouter accept the same "OpenAI-compatible" chat format:
    POST <base>/chat/completions  {model, messages:[{role, content}], max_tokens, temperature}
so one small function serves both. Gemini is the primary provider; OpenRouter is used as a
fallback only if its key and model are configured.
"""
import logging
import re
import time
from dataclasses import dataclass

import httpx

from core.config import settings

log = logging.getLogger(__name__)

GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/openai"
OPENROUTER_BASE = "https://openrouter.ai/api/v1"
RETRYABLE = {429, 500, 502, 503, 504}
_KEY_LIKE = re.compile(r"(AIza[0-9A-Za-z_\-]{10,}|sk-[0-9A-Za-z_\-]{10,})")


def _error_reason(resp: httpx.Response, api_key: str) -> str:
    """Short, key-free reason from a provider error body, e.g. 'API key not valid...'.
    Logged so a failed deploy can be diagnosed; never shown to users."""
    try:
        data = resp.json()
        if isinstance(data, list) and data:
            data = data[0]
        err = data.get("error", data) if isinstance(data, dict) else data
        reason = err.get("message") or err.get("status") if isinstance(err, dict) else str(err)
    except ValueError:
        reason = resp.text
    reason = " ".join(str(reason or "").split())[:200]
    if api_key:
        reason = reason.replace(api_key, "[key]")
    return _KEY_LIKE.sub("[key]", reason)


class AIUnavailable(Exception):
    """Raised when no provider could produce an answer. Callers show a graceful fallback."""


@dataclass
class Provider:
    name: str
    base_url: str
    api_key: str
    model: str


@dataclass
class AIResult:
    text: str
    model: str
    provider: str


def configured_providers() -> list[Provider]:
    gemini = Provider("gemini", GEMINI_BASE, settings.GEMINI_API_KEY, settings.GEMINI_MODEL)
    openrouter = Provider("openrouter", OPENROUTER_BASE, settings.OPENROUTER_API_KEY, settings.OPENROUTER_MODEL)
    if settings.AI_PROVIDER == "none":
        return []
    order = [gemini, openrouter] if settings.AI_PROVIDER == "gemini" else [openrouter, gemini]
    return [p for p in order if p.api_key and p.model]


def is_configured() -> bool:
    return bool(configured_providers())


def _call(provider: Provider, messages: list[dict], max_tokens: int, temperature: float) -> str:
    headers = {"Authorization": f"Bearer {provider.api_key}", "Content-Type": "application/json"}
    if provider.name == "openrouter":
        headers["X-Title"] = "FinGuard"
    body = {"model": provider.model, "messages": messages, "max_tokens": max_tokens, "temperature": temperature}
    resp = httpx.post(f"{provider.base_url}/chat/completions", json=body, headers=headers,
                      timeout=settings.AI_TIMEOUT_SECONDS)
    if resp.status_code != 200:
        # The caller logs the status and a key-free reason; provider errors never reach users.
        raise httpx.HTTPStatusError(f"{provider.name} returned {resp.status_code}",
                                    request=resp.request, response=resp)
    data = resp.json()
    try:
        text = data["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError) as exc:
        raise ValueError(f"unexpected response shape from {provider.name}") from exc
    if not isinstance(text, str) or not text.strip():
        raise ValueError(f"empty answer from {provider.name}")
    return text.strip()[:4000]


def complete(messages: list[dict], max_tokens: int | None = None, temperature: float = 0.3) -> AIResult:
    """Try each configured provider (with one retry on rate-limit/server errors)."""
    providers = configured_providers()
    if not providers:
        raise AIUnavailable("No AI provider is configured")
    max_tokens = max_tokens or settings.AI_MAX_OUTPUT_TOKENS
    for provider in providers:
        for attempt in (1, 2):
            started = time.perf_counter()
            try:
                text = _call(provider, messages, max_tokens, temperature)
                log.info("ai ok provider=%s model=%s ms=%d", provider.name, provider.model,
                         (time.perf_counter() - started) * 1000)
                return AIResult(text=text, model=provider.model, provider=provider.name)
            except httpx.HTTPStatusError as exc:
                code = exc.response.status_code
                log.warning("ai http error provider=%s status=%s attempt=%d reason=%s", provider.name, code,
                            attempt, _error_reason(exc.response, provider.api_key))
                if code in RETRYABLE and attempt == 1:
                    time.sleep(1.5)
                    continue
                break
            except (httpx.TimeoutException, httpx.TransportError) as exc:
                log.warning("ai network error provider=%s err=%s attempt=%d", provider.name, type(exc).__name__, attempt)
                if attempt == 1:
                    continue
                break
            except ValueError as exc:
                log.warning("ai bad response provider=%s err=%s", provider.name, exc)
                break
    raise AIUnavailable("All AI providers failed")
