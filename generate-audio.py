#!/usr/bin/env python3
"""Compatibility entry point for scripts/generate-audio.py."""

import runpy
from pathlib import Path

runpy.run_path(
    str(Path(__file__).resolve().parent / "scripts" / "generate-audio.py"),
    run_name="__main__",
)
