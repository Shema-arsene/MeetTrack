
import io
import os
import json
import wave
import queue
import time
import threading

import numpy as np
from flask import Flask, request, jsonify
from flask_cors import CORS
from flask_sock import Sock
from pydub import AudioSegment

from transcribe import transcribe_audio_to_segments
from summarizer import summarize_transcript

app = Flask(__name__)
CORS(app)
sock = Sock(app)

AUDIO_DIR = "sessions"
os.makedirs(AUDIO_DIR, exist_ok=True)

audio_chunks = queue.Queue()
speaker_events = []
recording_active = False
wav_path = os.path.join(AUDIO_DIR, "last_audio.wav")

def webm_chunk_to_pcm_wav(webm_bytes, wav_file):
    seg = AudioSegment.from_file(io.BytesIO(webm_bytes), format="webm")
    samples = seg.set_channels(1).set_frame_rate(16000).get_array_of_samples()
    arr = np.array(samples).astype(np.int16)
    if not os.path.exists(wav_file):
        with wave.open(wav_file, "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(16000)
            w.writeframes(arr.tobytes())
    else:
        with wave.open(wav_file, "rb") as r:
            params = r.getparams()
            pcm = r.readframes(r.getnframes())
        with wave.open(wav_file, "wb") as w:
            w.setparams(params)
            w.writeframes(pcm + arr.tobytes())

def worker_flush_audio():
    global recording_active
    while True:
        if not recording_active:
            time.sleep(0.05)
            continue
        try:
            buf = audio_chunks.get(timeout=0.1)
        except queue.Empty:
            continue
        if buf == b"__DONE__":
            recording_active = False
            continue
        webm_chunk_to_pcm_wav(buf, wav_path)

threading.Thread(target=worker_flush_audio, daemon=True).start()

@sock.route('/stream')
def stream(ws):
    global recording_active, wav_path, speaker_events
    try:
        if os.path.exists(wav_path):
            os.remove(wav_path)
    except:
        pass
    speaker_events = []
    recording_active = True
    while True:
        m = ws.receive()
        if m is None:
            break
        if isinstance(m, str):
            try:
                data = json.loads(m)
                if data.get("type") == "done":
                    audio_chunks.put(b"__DONE__")
                    break
            except:
                pass
        elif isinstance(m, (bytes, bytearray)):
            audio_chunks.put(m)
    ws.close()
    return ""

@app.post("/speaker_event")
def post_speaker_event():
    global speaker_events
    data = request.get_json(force=True, silent=True) or {}
    name = data.get("name")
    ts = float(data.get("ts", 0))
    if name and ts > 0:
        speaker_events.append({"name": name, "ts": ts})
    return jsonify(ok=True, count=len(speaker_events))

@app.post("/finalize")
# def finalize():
#     time.sleep(0.5)
#     segments = transcribe_audio_to_segments(wav_path)

#     assigned = []
#     if speaker_events:
#         base_ts = speaker_events[0]["ts"]
#     else:
#         base_ts = 0.0

#     for seg in segments:
#         mid = (seg["start"] + seg["end"]) / 2.0
#         if speaker_events:
#             closest = min(speaker_events, key=lambda ev: abs(ev["ts"] - (base_ts + mid)))
#             speaker = closest["name"]
#         else:
#             speaker = "Speaker"
#         assigned.append({
#             "speaker": speaker,
#             "start": seg["start"],
#             "end": seg["end"],
#             "text": seg["text"].strip()
#         })

#     transcript_lines = [f'{x["speaker"]}: {x["text"]}' for x in assigned]
#     transcript = "\n".join(transcript_lines)

#     summary, final_decision = summarize_transcript(transcript)

#     return jsonify({"transcript": transcript, "summary": summary, "final_decision": final_decision})


def finalize():
    # Mock transcript for testing
    transcript = [
        {"speaker": "Caleb", "text": "I think we should do the design first."},
        {"speaker": "Spongebob", "text": "We could go with a quick MVP."},
        {"speaker": "Patrick", "text": "I agree, then iterate on design."}
    ]

    # Call your summarization model (LLM) here
    summary = "The team decided to build a quick MVP first, then refine the design."
    final_decision = "Proceed with MVP development."

    return {
        "transcript": [f"{t['speaker']}: {t['text']}" for t in transcript],
        "summary": summary,
        "final_decision": final_decision
    }

@app.get("/health")
def health():
    return jsonify(ok=True, ts=time.time())

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5001, debug=True)
