#!/usr/bin/env python3
"""Download the pinned MIT M2M100 model and verify its SHA-256."""
import concurrent.futures
import hashlib
import json
import shutil
import time
from huggingface_hub import snapshot_download, hf_hub_url
import requests
from local_translation import MODEL_DIR

REPO="facebook/m2m100_418M"
REV="55c2e61bbf05dfb8d7abccdc3fae6fc8512fd636"
SHA="d907ea45e4e4b9db163382a6674f6218b3c59566fe06d77f4055c208b4e87ed1"
SIZE=1935796948
MODEL_DIR.mkdir(parents=True,exist_ok=True)
snapshot_download(REPO,revision=REV,local_dir=str(MODEL_DIR),
  allow_patterns=["config.json","generation_config.json","sentencepiece.bpe.model",
                  "special_tokens_map.json","tokenizer_config.json","vocab.json"])
dest=MODEL_DIR/"pytorch_model.bin"
parts=MODEL_DIR/".download-parts"
parts.mkdir(exist_ok=True)
url=hf_hub_url(REPO,"pytorch_model.bin",revision=REV)
count=8
def download(i):
    start=SIZE*i//count
    end=SIZE*(i+1)//count-1
    path=parts/str(i)
    if path.exists() and path.stat().st_size==end-start+1: return path
    for attempt in range(4):
        try:
            with requests.get(url,headers={"Range":f"bytes={start}-{end}","Accept-Encoding":"identity"},
                              stream=True,timeout=(25,120)) as r:
                r.raise_for_status()
                if r.status_code!=206 or r.headers.get("Content-Range")!=f"bytes {start}-{end}/{SIZE}":
                    raise ValueError("서버가 요청한 범위를 반환하지 않았습니다")
                with path.open("wb") as f:
                    for chunk in r.iter_content(1024*1024):
                        if chunk: f.write(chunk)
            if path.stat().st_size!=end-start+1: raise ValueError("다운로드 크기 불일치")
            print("모델 구간 완료",i+1,"/",count,flush=True)
            return path
        except (requests.RequestException,ValueError):
            if attempt==3: raise
            time.sleep(2**attempt)
if not dest.exists() or dest.stat().st_size!=SIZE:
    with concurrent.futures.ThreadPoolExecutor(max_workers=count) as pool:
        files=list(pool.map(download,range(count)))
    temp=MODEL_DIR/"pytorch_model.bin.tmp"
    with temp.open("wb") as out:
        for f in files:
            with f.open("rb") as inp: shutil.copyfileobj(inp,out,1024*1024)
    digest=hashlib.file_digest(temp.open("rb"),"sha256").hexdigest()
    if digest!=SHA: raise ValueError("모델 SHA-256 불일치. 설치를 중지합니다")
    temp.replace(dest)
else:
    with dest.open("rb") as f: digest=hashlib.file_digest(f,"sha256").hexdigest()
    if digest!=SHA: raise ValueError("기존 모델 SHA-256 불일치")
(MODEL_DIR/"source.json").write_text(json.dumps({"repo":REPO,"revision":REV,"sha256":SHA,"license":"MIT"},indent=2))
for f in parts.iterdir():
    if f.is_file() and f.name.isdigit(): f.unlink()
print("모델 저장 완료",MODEL_DIR,flush=True)
