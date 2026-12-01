from fastapi import FastAPI, UploadFile, HTTPException
from fastapi.responses import Response, HTMLResponse
from datetime import datetime
from utils import hash_str
from database import upload_file_to_db

app = FastAPI()


@app.get("/", response_class=HTMLResponse)
def read_root():
    return "<h1>Hello World</h1>"


@app.post("/upload")
async def upload_file(file: UploadFile):
    dt = datetime.now().strftime("%Y%m%d%H%M%S")
    name = hash_str(dt)

    if not upload_file_to_db(file, name):
        raise HTTPException(status_code=504, detail="File upload failed")

    file.filename = name
    return {"filename": file.filename}


@app.get("/get/{filename}")
def get_file(filename: str, key: str):
    # TODO
    pass
