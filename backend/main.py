import os
import time
import uuid

from fastapi import FastAPI, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response

from database import get_file_from_db, init_db, upload_file_to_db

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)

MAX_UPLOAD_SIZE = int(os.getenv("MAX_UPLOAD_SIZE", str(10 * 1024 * 1024)))
UPLOAD_RATE_LIMIT = int(os.getenv("UPLOAD_RATE_LIMIT", "10"))
UPLOAD_RATE_WINDOW = int(os.getenv("UPLOAD_RATE_WINDOW", "60"))
_upload_requests = {}


@app.on_event("startup")
def startup():
    init_db()


@app.post("/upload")
async def upload_file(request: Request, file: UploadFile):
    # rate limiting
    ip = request.client.host if request.client else "unknown"
    now = time.time()
    times = [t for t in _upload_requests.get(ip, []) if now - t < UPLOAD_RATE_WINDOW]
    if len(times) >= UPLOAD_RATE_LIMIT:
        _upload_requests[ip] = times
        raise HTTPException(status_code=429, detail="Too many uploads")
    times.append(now)
    _upload_requests[ip] = times

    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Empty file")
    if len(data) > MAX_UPLOAD_SIZE:
        raise HTTPException(status_code=413, detail="File too large")

    name = uuid.uuid4().hex
    try:
        upload_file_to_db(name, data, file.content_type)
    except Exception:
        raise HTTPException(status_code=500, detail="File upload failed")

    return {"filename": name}


@app.get("/files/{name}")
def get_file(name: str):
    row = get_file_from_db(name)
    if not row:
        raise HTTPException(status_code=404, detail="File not found")
    content_type, data = row
    return Response(content=bytes(data), media_type=content_type or "application/octet-stream")
