
import os
import requests

OLLAMA_HOST = os.environ.get("OLLAMA_HOST", "http://localhost:11434")
OLLAMA_MODEL = os.environ.get("OLLAMA_MODEL", "mistral:7b")
OPENAI_API_KEY = os.environ.get("OPENAI_API_KEY", None)

def _ollama_generate(prompt: str) -> str:
    try:
        r = requests.post(f"{OLLAMA_HOST}/api/generate", json={"model": OLLAMA_MODEL, "prompt": prompt, "stream": False}, timeout=120)
        r.raise_for_status()
        data = r.json()
        return data.get("response", "").strip()
    except Exception as e:
        return f"[summarizer error: {e}]"

def summarize_transcript(transcript: str):
    if len(transcript) < 8000:
        chunks = [transcript]
    else:
        lines = transcript.splitlines()
        chunks = []
        cur = []
        cur_len = 0
        for ln in lines:
            cur.append(ln)
            cur_len += len(ln) + 1
            if cur_len > 5000:
                chunks.append("\n".join(cur))
                cur = []
                cur_len = 0
        if cur:
            chunks.append("\n".join(cur))

    def chunk_summary(txt):
        prompt = (
            "You are a meeting notes assistant. "
            "Summarize the following transcript into concise bullet points and extract key decisions and action items. "
            "Keep it neutral and clear.\n\n"
            "Transcript:\n"
            f"{txt}\n\n"
            "Return JSON with fields:\n"
            '- "bullets": array of 5-10 bullet points\n'
            '- "decisions": array of explicit decisions\n'
            '- "actions": array of action items (owner and deadline if inferable)\n'
        )
        return _ollama_generate(prompt)

    partials = [chunk_summary(c) for c in chunks]
    merge_prompt = (
        "You will be given multiple JSON-like summaries from different chunks of a meeting. "
        'Merge them into a single clean JSON with fields: "bullets", "decisions", "actions". '
        "Remove duplicates, keep it concise.\n\n"
        "CHUNK SUMMARIES:\n"
        f"{partials}\n"
    )
    merged = _ollama_generate(merge_prompt)

    final_decision_prompt = (
        "Based on the merged summary below, write exactly three simple sentences that capture the final decision or plan of the meeting. "
        "Avoid bullets, marketing language, or suggestions - just state what was decided.\n\n"
        "Merged summary:\n"
        f"{merged}\n"
    )
    final_decision = _ollama_generate(final_decision_prompt)

    readable_prompt = (
        "Turn the merged JSON-style summary below into a short paragraph (4-6 sentences) that non-technical stakeholders can read "
        "to understand the meeting outcomes. Be specific.\n\n"
        "Merged summary:\n"
        f"{merged}\n"
    )
    paragraph = _ollama_generate(readable_prompt)

    return paragraph, final_decision.strip()
