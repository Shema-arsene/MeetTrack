
from faster_whisper import WhisperModel

MODEL_NAME = "base"
model = None

def load_model():
    global model
    if model is None:
        model = WhisperModel(MODEL_NAME, device="cpu", compute_type="int8")

def transcribe_audio_to_segments(wav_path: str):
    load_model()
    segments_out = []
    if not wav_path:
        return segments_out
    segments, info = model.transcribe(
        wav_path, beam_size=1, vad_filter=True, vad_parameters=dict(min_silence_duration_ms=300)
    )
    for seg in segments:
        segments_out.append({"start": float(seg.start), "end": float(seg.end), "text": seg.text})
    return segments_out
