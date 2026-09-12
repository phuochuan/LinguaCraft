# Speech-to-Text Test POC

## Scope

`/admin/stt-test` is an isolated technical test for Mandarin transcription. It converts transcript text to Simplified Chinese, does not persist audio or results, and does not connect to any learning or question-bank flow.

The authenticated Admin API writes the upload to the operating system temporary directory, invokes `scripts/stt/transcribe.py` without a shell, parses its JSON stdout, and removes the temporary directory in `finally`.

## Local setup

```bash
python -m venv .venv
```

Activate it on Linux/macOS:

```bash
source .venv/bin/activate
```

Activate it on Windows:

```bat
.venv\Scripts\activate
```

Install the Python dependency:

```bash
pip install -r scripts/stt/requirements.txt
```

If audio decoding fails in the local environment, verify FFmpeg availability with:

```bash
ffmpeg -version
```

Set the Python executable used by the Next.js backend. When using a project virtual environment, point this at that environment's interpreter:

```env
PYTHON_EXECUTABLE=.venv/bin/python
```

On Windows, for example:

```env
PYTHON_EXECUTABLE=.venv\Scripts\python.exe
```

Optional configuration:

```env
WHISPER_MODEL=small
WHISPER_DEVICE=cpu
WHISPER_COMPUTE_TYPE=int8
STT_TIMEOUT_MS=1800000
```

The model is downloaded by `faster-whisper` on first use. Test the script directly with:

```bash
python scripts/stt/transcribe.py test.mp3
```

The script writes JSON only to stdout and errors only to stderr.
