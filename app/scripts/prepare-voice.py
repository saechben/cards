"""Render the fixed local interview prompts once. No user text or audio is used."""
import json
from pathlib import Path
import wave
import numpy as np
import sherpa_onnx as s


def synthesizer(german):
    if german:
        root = ".openai/vits-piper-de_DE-thorsten-high/"
        config = s.OfflineTtsModelConfig(num_threads=3, vits=s.OfflineTtsVitsModelConfig(
            model=root+"de_DE-thorsten-high.onnx", tokens=root+"tokens.txt",
            data_dir=root+"espeak-ng-data"))
    else:
        root = ".openai/kokoro-int8-multi-lang-v1_1/"
        config = s.OfflineTtsModelConfig(num_threads=3, kokoro=s.OfflineTtsKokoroModelConfig(
            model=root+"model.int8.onnx", voices=root+"voices.bin", tokens=root+"tokens.txt",
            lexicon=root+"lexicon-us-en.txt", data_dir=root+"espeak-ng-data", lang="en-us"))
    return s.OfflineTts(s.OfflineTtsConfig(model=config))


def render(path, question, german):
    if german not in voices:
        voices[german] = synthesizer(german)
    clip = voices[german].generate(question.replace("’", "'"), sid=0, speed=1.02 if german else 0.94)
    with wave.open(str(path), "wb") as file:
        file.setparams((1, 2, clip.sample_rate, 0, "NONE", "NONE"))
        file.writeframes((np.clip(clip.samples, -1, 1) * 32767).astype("<i2").tobytes())



voices = {}
prompts = json.loads(Path("scripts/voice-prompts.json").read_text())
target = Path(".openai/questions")
target.mkdir(exist_ok=True)
for key, question in prompts.items():
    render(target / (key+".wav"), question, key in {"erinnerung", "stil", "foto"})
