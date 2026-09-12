#!/usr/bin/env python3
"""Normalize faster-whisper output for the FunChinese exam worker."""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from typing import Any

from faster_whisper import WhisperModel
from opencc import OpenCC


def fail(message: str) -> None:
    print(message, file=sys.stderr, flush=True)
    raise SystemExit(1)


def milliseconds(value: Any) -> int | None:
    if value is None:
        return None
    return max(0, round(float(value) * 1000))


def main() -> None:
    if len(sys.argv) != 3:
        fail("Usage: transcribe.py <audio-path> <output-json-path>")

    audio_path = Path(sys.argv[1])
    output_path = Path(sys.argv[2])
    if not audio_path.is_file():
        fail("MISSING_SOURCE_AUDIO: Audio file does not exist")

    converter = OpenCC("t2s")
    warnings: list[str] = []
    try:
        model = WhisperModel(
            os.getenv("WHISPER_MODEL", "small"),
            device=os.getenv("WHISPER_DEVICE", "cpu"),
            compute_type=os.getenv("WHISPER_COMPUTE_TYPE", "int8"),
        )
        iterator, info = model.transcribe(
            str(audio_path),
            language=os.getenv("WHISPER_LANGUAGE", "zh"),
            word_timestamps=True,
            vad_filter=True,
        )
        segments: list[dict[str, Any]] = []
        text_parts: list[str] = []
        for index, segment in enumerate(iterator, start=1):
            text = converter.convert(segment.text.strip())
            text_parts.append(text)
            words: list[dict[str, Any]] = []
            for word in segment.words or []:
                start_ms = milliseconds(word.start)
                end_ms = milliseconds(word.end)
                if start_ms is None or end_ms is None or end_ms <= start_ms:
                    warnings.append(f"segment {index}: omitted word without usable timestamp")
                    continue
                words.append({
                    "text": converter.convert(word.word.strip()),
                    "startMs": start_ms,
                    "endMs": end_ms,
                })
            segments.append({
                "id": f"seg-{index:06d}",
                "startMs": milliseconds(segment.start) or 0,
                "endMs": milliseconds(segment.end) or 1,
                "text": text,
                "words": words,
            })

        payload = {
            "schemaVersion": 1,
            "language": info.language,
            "languageProbability": float(info.language_probability),
            "durationMs": milliseconds(info.duration) or 1,
            "text": "".join(text_parts),
            "segments": segments,
            "warnings": sorted(set(warnings)),
        }
        temporary = output_path.with_suffix(output_path.suffix + ".tmp")
        temporary.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
        temporary.replace(output_path)
        print(json.dumps({"status": "ok", "segments": len(segments)}), file=sys.stderr, flush=True)
    except Exception as error:
        fail(f"TRANSCRIPTION_FAILED: {error}")


if __name__ == "__main__":
    main()

