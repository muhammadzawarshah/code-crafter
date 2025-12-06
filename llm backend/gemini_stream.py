import google.generativeai as genai
from typing import Generator

# ------------------------------------------------------------
# SAFE STREAMING WRAPPER FOR GEMINI (flash → pro fallback)
# ------------------------------------------------------------

def stream_from_gemini(prompt: str, model_name: str = "gemini-2.5-flash") -> Generator[str, None, None]:
    """
    Streams text chunks safely from Gemini.
    - Handles missing `.text` parts and finish_reason=1 cases
    - Auto-fallback from flash → pro if blocked or empty
    - Yields plain text chunks (generator of str)
    """

    system_prefix = (
        "You are an AI code generator specialized in React, TypeScript, Tailwind, and backend code. "
        "Always produce clean, functional, runnable code. "
        "If blocked, paraphrase safely and continue. "
        "Avoid explanations — output only code or relevant text."
    )

    def _safe_yield(stream):
        """
        Internal helper that yields safely even if chunk.text is missing.
        """
        for chunk in stream:
            text = ""
            try:
                if hasattr(chunk, "text") and chunk.text:
                    text = chunk.text
                elif getattr(chunk, "candidates", None):
                    # manually collect parts if .text missing
                    for cand in chunk.candidates:
                        if hasattr(cand, "content") and cand.content.parts:
                            for part in cand.content.parts:
                                if hasattr(part, "text"):
                                    text += part.text
                if text.strip():
                    yield text
            except Exception as inner_e:
                print(f"[Gemini] ⚠️ Stream parse error: {inner_e}")

    def _do_stream(_model_name: str):
        """
        Core streaming call for given model.
        """
        model = genai.GenerativeModel(model_name=_model_name)
        stream = model.generate_content(f"{system_prefix}\n\n{prompt}", stream=True)
        yield from _safe_yield(stream)

    # ------------------------------------------------------------
    # Try flash first
    # ------------------------------------------------------------
    try:
        yielded_any = False
        for piece in _do_stream(model_name):
            yielded_any = True
            yield piece
        if not yielded_any:
            raise ValueError("Empty output from flash")

    # ------------------------------------------------------------
    # Fallback to pro
    # ------------------------------------------------------------
    except Exception as e:
        print(f"[Gemini] ⚠️ flash failed ({e}), retrying with gemini-2.5-pro...")
        try:
            yielded_any = False
            for piece in _do_stream("gemini-2.5-pro"):
                yielded_any = True
                yield piece
            if not yielded_any:
                print("[Gemini] ⚠️ pro also returned empty output.")
        except Exception as e2:
            print(f"[Gemini] ❌ pro failed: {e2}")
