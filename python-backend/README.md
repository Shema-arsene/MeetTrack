
# Meet Summarizer (Hackathon Edition)

End-to-end demo: a Chrome extension captures a Google Meet tab's audio,
tracks active speaker from the DOM, sends audio to a Flask backend over WebSocket,
transcribes with `faster-whisper`, aligns speaker names to text segments, and
produces a summary + a three-sentence final decision using a local LLM via Ollama.

## Quick Start

### 1) Backend

```bash
cd python-backend
python -m venv .venv && source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt
# optional: run Ollama locally and pull a model
# https://ollama.com
ollama pull llama3.1:8b
export OLLAMA_MODEL=llama3.1:8b
python app.py
```

This starts Flask on http://localhost:5001 and a WS endpoint at ws://localhost:5001/stream.

### 2) Extension

- Go to chrome://extensions -> enable Developer mode -> Load unpacked -> select the extension/ folder.
- Open a Google Meet, you will see a floating "Meet Summarizer" card.
- Click Start to begin recording, Stop to finish, then Summarize.

Note: On Windows, install ffmpeg and ensure it's on PATH so pydub can decode webm/opus.

## Architecture Notes

- Audio: captured using chrome.tabCapture (MV3). Chunks (webm/opus) are sent over WS to the backend and appended to a mono 16k WAV.
- Speaker attribution: We track the active speaker name from the Meet DOM (heuristic) and align it to transcription segments by timestamp.
- Transcription: faster-whisper base model on CPU (swap to large-v3 on GPU).
- Summarization: Local LLM via Ollama (llama3.1:8b). Replace with OpenAI if desired.
- Scalability: Move chunk processing to a queue (Redis), store raw audio in object storage, GPU inference for Whisper + LLM.

## Hackathon Extras

- Live caption overlay with per-speaker color chips.
- Export minutes to Markdown/PDF/Notion/Google Docs.
- Action-item sync (Linear/Jira/Trello) with owners & due dates.
- "Who said what?" search over the transcript.
- Topic timelines & sentiment heatmap.
- Multi-language with larger Whisper models.
- Realtime bot that posts key moments to chat.

## Privacy

- Show a red indicator while recording.
- Provide "delete meeting data" control.
- Keep audio local by default.
