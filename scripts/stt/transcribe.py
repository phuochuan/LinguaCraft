#!/usr/bin/env python3
"""Transcribe one Mandarin audio file and write a single JSON object to stdout."""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from typing import Any

from faster_whisper import WhisperModel
from opencc import OpenCC


def fail(message: str) -> None:
    print(message, file=sys.stderr)
    raise SystemExit(1)


def optional_timestamp(value: Any) -> float | None:
    return float(value) if value is not None else None


def main() -> None:
    if len(sys.argv) != 2:
        fail("Usage: transcribe.py <audio-path>")

    audio_path = Path(sys.argv[1])
    if not audio_path.is_file():
        fail("Audio file does not exist")

    model_name = os.getenv("WHISPER_MODEL", "small")
    device = os.getenv("WHISPER_DEVICE", "cpu")
    compute_type = os.getenv("WHISPER_COMPUTE_TYPE", "int8")

    try:
        simplified_chinese = OpenCC("t2s")
        model = WhisperModel(
            model_name,
            device=device,
            compute_type=compute_type,
        )
        segment_iterator, info = model.transcribe(
            str(audio_path),
            language="zh",
            word_timestamps=True,
            vad_filter=True,
        )

        result_segments: list[dict[str, Any]] = []
        transcript_parts: list[str] = []

        for segment in segment_iterator:
            text = simplified_chinese.convert(segment.text.strip())
            transcript_parts.append(text)

            words = []
            for word in segment.words or []:
                words.append(
                    {
                        "word": simplified_chinese.convert(word.word.strip()),
                        "start": optional_timestamp(word.start),
                        "end": optional_timestamp(word.end),
                    }
                )

            result_segments.append(
                {
                    "start": float(segment.start),
                    "end": float(segment.end),
                    "text": text,
                    "words": words,
                }
            )

        result = {
            "language": info.language,
            "languageProbability": float(info.language_probability),
            "duration": float(info.duration),
            "text": "".join(transcript_parts),
            "segments": result_segments,
        }
        print(json.dumps(result, ensure_ascii=False), flush=True)
    except Exception as error:
        fail(f"Transcription failed: {error}")


if __name__ == "__main__":
    main()
