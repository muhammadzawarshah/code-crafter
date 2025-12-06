import os
import io
import json
import uuid
import shutil
import socket
import subprocess
import sys
import traceback
import logging
from datetime import datetime

from fastapi import FastAPI, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, FileResponse
import google.generativeai as genai
from module1_core import prompt_to_frontend, extract_files, make_zip

# ------------------------------------------------------------
# Setup
# ------------------------------------------------------------
logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)s | %(message)s")
logger = logging.getLogger("uvicorn.error")

DOWNLOAD_DIR, PREVIEW_DIR = "generated_zips", "temp_previews"
os.makedirs(DOWNLOAD_DIR, exist_ok=True)
os.makedirs(PREVIEW_DIR, exist_ok=True)

if key := os.getenv("GEMINI_API_KEY"):
    genai.configure(api_key=key)
else:
    print("⚠️ GEMINI_API_KEY not set")

app = FastAPI(title="CodeCraft Live Build Logs", version="16.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ------------------------------------------------------------
# Helpers
# ------------------------------------------------------------
def log(msg: str):
    ts = datetime.now().strftime("%H:%M:%S")
    line = f"[{ts}] {msg}"
    print(line)
    return line + "\n"

def get_npm_path():
    return shutil.which("npm.cmd" if sys.platform == "win32" else "npm")

def find_free_port(start=5173, max_tries=30):
    port = start
    for _ in range(max_tries):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(("", port))
                return port
            except OSError:
                port += 1
    raise RuntimeError("No free port found")

# ------------------------------------------------------------
# Stream Endpoint
# ------------------------------------------------------------
@app.post("/api/generate/stream")
async def generate_stream(specs: str = Form(...)):
    npm_path = get_npm_path()
    if not npm_path:
        raise HTTPException(500, "npm not found")

    def event_stream():
        try:
            session_id = uuid.uuid4().hex
            session_path = os.path.join(PREVIEW_DIR, session_id)
            os.makedirs(session_path, exist_ok=True)
            yield log("🔧 Starting Gemini generation...\n")

            full_output = ""
            system_prompt = (
                "You are an AI code generator. Output a full, runnable React + TypeScript + Tailwind project only."
            )
            for chunk in prompt_to_frontend(f"{system_prompt}\n\n{specs}"):
                if chunk.strip():
                    full_output += chunk
                    yield chunk

            yield "\n✅ Generation complete.\n"
            files = extract_files(full_output)
            if not files:
                yield "⚠️ No files extracted.\n"
                return

            filenames = [f[0] for f in files]
            if "index.html" not in filenames:
                files.append(("index.html", "<!doctype html><html><body><div id='root'></div><script type='module' src='/src/main.tsx'></script></body></html>"))
            if not any(os.path.basename(f[0]) == "package.json" for f in files):
                pkg = {
                    "name": "ai-app",
                    "private": True,
                    "version": "1.0.0",
                    "scripts": {"dev": "vite", "build": "vite build", "preview": "vite preview"},
                    "dependencies": {"react": "^18.2.0", "react-dom": "^18.2.0"},
                    "devDependencies": {"vite": "^5.0.0", "typescript": "^5.3.0", "tailwindcss": "^3.4.0"},
                }
                files.append(("package.json", json.dumps(pkg, indent=2)))

            for fn, content in files:
                path = os.path.join(session_path, fn)
                os.makedirs(os.path.dirname(path), exist_ok=True)
                with open(path, "w", encoding="utf-8") as f:
                    f.write(content)
            yield f"📂 Project written to: {session_path}\n"

            # ---------------- Install Dependencies ----------------
            yield "📦 Installing dependencies...\n"
            install_proc = subprocess.Popen(
                [npm_path, "install", "--legacy-peer-deps", "--no-audit", "--no-fund"],
                cwd=session_path,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                creationflags=subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0,
            )
            for i, line in enumerate(install_proc.stdout):
                if i < 60:
                    yield f"[install] {line}"
                elif i == 60:
                    yield "… (installation continues silently)\n"
            install_proc.wait()

            if install_proc.returncode != 0:
                yield f"⚠️ npm install failed (code {install_proc.returncode}), retrying...\n"
                subprocess.run([npm_path, "install", "--force"], cwd=session_path)

            # ---------------- Run Vite silently ----------------
            port = find_free_port()
            yield f"🚀 Launching Vite dev server silently on port {port}...\n"

            node_exe = os.path.join(os.path.dirname(npm_path), "node.exe")
            vite_path = os.path.join(session_path, "node_modules", "vite", "bin", "vite.js")
            if not os.path.exists(vite_path):
                vite_path = "node_modules/vite/bin/vite.js"

            flags = 0
            if sys.platform == "win32":
                flags = subprocess.CREATE_NO_WINDOW | subprocess.CREATE_NEW_PROCESS_GROUP | subprocess.DETACHED_PROCESS

            subprocess.Popen(
                [node_exe, vite_path, "--port", str(port)],
                cwd=session_path,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                creationflags=flags,
                start_new_session=True,
            )

            preview_url = f"http://127.0.0.1:{port}/"
            yield (
                f"\n✅ Dev server running silently!\n"
                f"🌐 <a href='{preview_url}' target='_blank' "
                f"style='color:white;background:#4F46E5;padding:8px 14px;border-radius:6px;text-decoration:none;'>"
                f"🔗 Open Live Preview</a>\n"
            )

            # ---------------- Zip for download ----------------
            zip_bytes = make_zip(files)
            zip_name = f"{uuid.uuid4().hex}.zip"
            zip_path = os.path.join(DOWNLOAD_DIR, zip_name)
            with open(zip_path, "wb") as f:
                f.write(zip_bytes.getvalue())
            dl = f"http://127.0.0.1:8000/api/download/{zip_name}"
            yield (
                f"\n⬇️ <a href='{dl}' style='color:white;background:#10B981;"
                f"padding:8px 14px;border-radius:6px;text-decoration:none;' download>"
                f"📦 Download Project ZIP</a>\n🎉 Done!\n"
            )

        except Exception as e:
            logger.error("".join(traceback.format_exception(type(e), e, e.__traceback__)))
            yield f"❌ ERROR: {e}\n"

    return StreamingResponse(event_stream(), media_type="text/plain")

# ------------------------------------------------------------
# Download
# ------------------------------------------------------------
@app.get("/api/download/{filename}")
def download_file(filename: str):
    path = os.path.join(DOWNLOAD_DIR, filename)
    if not os.path.exists(path):
        raise HTTPException(404, "File not found")
    return FileResponse(path, media_type="application/zip", filename=filename)

# ------------------------------------------------------------
# Root
# ------------------------------------------------------------
@app.get("/")
def home():
    return {"message": "✅ CodeCraft Live Logs + Build API running"}
