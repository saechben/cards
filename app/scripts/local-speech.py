"""Loopback development only. Decode audio in memory, one utterance at a time."""
import base64
import json
import subprocess
import sys
import numpy as np
import torch
import whisper

torch.set_num_threads(4)
model = whisper.load_model("base", device="cpu", download_root=".openai")
print(json.dumps({"ready": True}), flush=True)
for line in sys.stdin:
    try:
        job = json.loads(line)
        clip = base64.b64decode(job["audio"], validate=True)
        pcm = subprocess.run(
            ["ffmpeg", "-nostdin", "-v", "error", "-protocol_whitelist", "pipe",
             "-i", "pipe:0", "-vn", "-t", "90", "-ac", "1", "-ar", "16000",
             "-f", "s16le", "pipe:1"],
            input=clip, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            timeout=10, check=True,
        ).stdout
        samples = np.frombuffer(pcm, np.int16).astype(np.float32) / 32768
        words = ""
        if samples.size and np.max(np.abs(samples)) > 0.008:
            result = model.transcribe(samples, fp16=False, temperature=0,
                                      language=job.get("language"), condition_on_previous_text=False)
            words = result["text"].strip()
        print(json.dumps({"text": words}), flush=True)
    except Exception:
        print(json.dumps({"error": "Could not decode audio"}), flush=True)
