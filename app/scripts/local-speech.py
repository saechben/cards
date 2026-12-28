"""Loopback development. Keep speech models resident and audio in memory."""
import base64
import json
import subprocess
import sys
import numpy as np


def transcribe(audio, language):
    pcm = subprocess.run(
        ["ffmpeg", "-nostdin", "-v", "error", "-protocol_whitelist", "pipe",
         "-i", "pipe:0", "-vn", "-t", "90", "-ac", "1", "-ar", "16000",
         "-f", "s16le", "pipe:1"],
        input=base64.b64decode(audio, validate=True), stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL, timeout=10, check=True,
    ).stdout
    samples = np.frombuffer(pcm, np.int16).astype(np.float32) / 32768
    if not samples.size or np.max(np.abs(samples)) <= 0.008:
        return ""
    if not fast:
        return model.transcribe(samples, fp16=False, temperature=0, language=language,
                                condition_on_previous_text=False)["text"].strip()
    # Whisper has a 30 second window. Split long turns at a nearby quiet pause.
    words = []
    while samples.size:
        n = len(samples)
        if n > 29 * 16000:
            levels = np.abs(samples[24*16000:29*16000]).reshape(-1, 1600).mean(axis=1)
            n = 24 * 16000 + np.argmin(levels) * 1600 + 800
        stream = model.create_stream()
        stream.accept_waveform(16000, samples[:n])
        model.decode_stream(stream)
        words.append(stream.result.text.strip())
        samples = samples[n:]
    return " ".join(words).strip()


fast = "--fast" in sys.argv
if fast:
    import sherpa_onnx as s
    prefix = ".openai/sherpa-onnx-whisper-base/base-"
    model = s.OfflineRecognizer.from_whisper(
        encoder=prefix+"encoder.int8.onnx", decoder=prefix+"decoder.int8.onnx",
        tokens=prefix+"tokens.txt", language="", num_threads=3)
else:
    import torch
    import whisper
    torch.set_num_threads(4)
    model = whisper.load_model("base", device="cpu", download_root=".openai")

print(json.dumps({"ready": True}), flush=True)
for line in sys.stdin:
    try:
        job = json.loads(line)
        result = {"text": transcribe(job["audio"], job.get("language"))}
        print(json.dumps(result), flush=True)
    except Exception:
        print(json.dumps({"error": "Could not process audio"}), flush=True)
