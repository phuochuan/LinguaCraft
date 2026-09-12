#!/usr/bin/env python3
"""Generate Chinese MP3 files through Azure Speech REST API."""

import argparse
import asyncio
import json
import os
from pathlib import Path
import subprocess
import urllib.error
import urllib.request
from xml.sax.saxutils import escape, quoteattr

DEFAULT_REGION = "koreacentral"
DEFAULT_VOICE = "zh-CN-XiaomengNeural"
DEFAULT_OUTPUT_FORMAT = "audio-24khz-48kbitrate-mono-mp3"
PROJECT_ROOT = Path(__file__).resolve().parent.parent


def azure_config():
    region = os.getenv("AZURE_SPEECH_REGION", DEFAULT_REGION).strip()
    endpoint = os.getenv(
        "AZURE_SPEECH_ENDPOINT",
        f"https://{region}.tts.speech.microsoft.com/cognitiveservices/v1",
    ).rstrip("/")
    key = os.getenv("AZURE_SPEECH_KEY", "").strip()
    if not key:
        raise RuntimeError("Missing AZURE_SPEECH_KEY")
    return {
        "endpoint": endpoint,
        "key": key,
        "voice": os.getenv("AZURE_SPEECH_VOICE", DEFAULT_VOICE).strip(),
        "format": os.getenv("AZURE_SPEECH_OUTPUT_FORMAT", DEFAULT_OUTPUT_FORMAT).strip(),
        "user_agent": os.getenv("AZURE_SPEECH_USER_AGENT", "chinese-learning").strip(),
        "timeout": float(os.getenv("AZURE_SPEECH_TIMEOUT_MS", "30000")) / 1000,
    }


def request_audio(text: str) -> bytes:
    config = azure_config()
    voice = quoteattr(config["voice"])
    ssml = (
        '<speak version="1.0" xml:lang="zh-CN">'
        f'<voice xml:lang="zh-CN" name={voice}>{escape(text)}</voice>'
        "</speak>"
    ).encode("utf-8")
    request = urllib.request.Request(
        config["endpoint"],
        data=ssml,
        method="POST",
        headers={
            "Content-Type": "application/ssml+xml",
            "Ocp-Apim-Subscription-Key": config["key"],
            "X-Microsoft-OutputFormat": config["format"],
            "User-Agent": config["user_agent"],
        },
    )
    with urllib.request.urlopen(request, timeout=config["timeout"]) as response:
        audio = response.read()
    if not audio:
        raise RuntimeError("Azure Speech returned empty audio")
    return audio


def audio_object_key(text: str) -> str:
    result = subprocess.run(
        ["node", "scripts/s3-audio-object.mjs", "key", "words", text],
        cwd=PROJECT_ROOT,
        check=True,
        capture_output=True,
        text=True,
    )
    return result.stdout.strip()


def s3_object_exists(key: str) -> bool:
    result = subprocess.run(
        ["node", "scripts/s3-audio-object.mjs", "exists", key],
        cwd=PROJECT_ROOT,
        check=False,
        stdout=subprocess.DEVNULL,
    )
    if result.returncode not in (0, 1):
        raise RuntimeError("Unable to check S3 audio cache")
    return result.returncode == 0


def upload_audio(key: str, audio: bytes):
    subprocess.run(
        ["node", "scripts/s3-audio-object.mjs", "upload", key],
        cwd=PROJECT_ROOT,
        input=audio,
        check=True,
    )


async def generate_audio(text: str) -> str:
    key = audio_object_key(text)
    if await asyncio.to_thread(s3_object_exists, key):
        return key
    audio = await asyncio.to_thread(request_audio, text)
    await asyncio.to_thread(upload_audio, key, audio)
    return key


async def process_file(input_file: str):
    with open(input_file, encoding="utf-8") as source:
        words = json.load(source)
    success = skipped = 0
    for index, word in enumerate(words, 1):
        hanzi = word.get("hanzi", "").strip()
        if not hanzi:
            continue
        key = audio_object_key(hanzi)
        if await asyncio.to_thread(s3_object_exists, key):
            skipped += 1
            continue
        try:
            key = await generate_audio(hanzi)
            success += 1
            print(f"[{index}/{len(words)}] ✓ {hanzi} → {key}")
        except (OSError, RuntimeError, urllib.error.URLError) as error:
            print(f"[{index}/{len(words)}] ✗ {hanzi}: {error}")
    print(f"\nDone: {success} generated, {skipped} skipped, {len(words)} total")


async def generate_single(text: str):
    key = await generate_audio(text)
    print(f"Generated: {key}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Generate Chinese audio using Azure Speech")
    parser.add_argument("--text", help="Single text to generate audio for")
    parser.add_argument("--file", help="JSON file with vocabulary list")
    args = parser.parse_args()
    if args.text:
        asyncio.run(generate_single(args.text))
    elif args.file:
        asyncio.run(process_file(args.file))
    else:
        parser.print_help()
