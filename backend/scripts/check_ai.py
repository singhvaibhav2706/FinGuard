"""Check that the AI provider configured in backend/.env really works.

Run from backend/:   python -m scripts.check_ai
Prints the provider, model and a short test answer. Never prints the API key.
"""
import sys

import httpx

from core.config import settings
from services.ai import client


def list_gemini_models() -> list[str]:
    r = httpx.get("https://generativelanguage.googleapis.com/v1beta/openai/models",
                  headers={"Authorization": f"Bearer {settings.GEMINI_API_KEY}"}, timeout=15)
    r.raise_for_status()
    return sorted(m["id"] for m in r.json().get("data", []))


def main() -> int:
    providers = client.configured_providers()
    if not providers:
        print("No AI provider configured. Set GEMINI_API_KEY in backend/.env")
        return 1
    print("Providers in order:", ", ".join(f"{p.name} ({p.model})" for p in providers))
    if settings.GEMINI_API_KEY:
        try:
            models = list_gemini_models()
            flash = [m for m in models if "flash" in m][:10]
            print(f"Key accepted by Google. {len(models)} models available, e.g. {', '.join(flash)}")
        except httpx.HTTPStatusError as exc:
            print(f"Google rejected the key or request: HTTP {exc.response.status_code}")
    try:
        result = client.complete([{"role": "user", "content": "Reply with exactly: FinGuard AI OK"}], max_tokens=50)
    except client.AIUnavailable:
        print("Test call FAILED (see warnings above for the HTTP status).")
        return 1
    print(f"Test call OK via {result.provider} / {result.model}: {result.text!r}")
    return 0


if __name__ == "__main__":
    from core.logging_config import setup_logging
    setup_logging()
    sys.exit(main())
