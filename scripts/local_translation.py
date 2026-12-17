"""Optional offline French-to-Korean translation. No network access at runtime."""
import importlib.util
import contextlib
import json
import os
import re
import select
import subprocess
import sys
import threading
import time
from pathlib import Path

MODEL_DIR=Path(os.environ.get("ATELIER_LOCAL_MODEL",Path(__file__).resolve().parent/"models"/"m2m100"))
_model=None
_tokenizer=None
_lock=threading.Lock()

def available():
    return (MODEL_DIR/"source.json").is_file() and (MODEL_DIR/"config.json").is_file() and (MODEL_DIR/"sentencepiece.bpe.model").is_file() and ((MODEL_DIR/"pytorch_model.bin").is_file() or (MODEL_DIR/"model.safetensors").is_file()) and all(
      importlib.util.find_spec(m) is not None for m in ("torch","transformers","sentencepiece"))

def translate(text):
    global _model,_tokenizer
    if not available(): raise RuntimeError("로컬 번역 모델 또는 라이브러리가 설치되지 않았습니다")
    with _lock:
        import torch
        if _model is None:
            from transformers import M2M100ForConditionalGeneration,M2M100Tokenizer
            torch.set_num_threads(max(1,int(os.environ.get("LOCAL_TRANSLATION_THREADS","2"))))
            _tokenizer=M2M100Tokenizer.from_pretrained(str(MODEL_DIR),local_files_only=True)
            _model=M2M100ForConditionalGeneration.from_pretrained(str(MODEL_DIR),local_files_only=True).eval()
            _tokenizer.src_lang="fr"
        # Short segments reduce truncation and keep dates visible for review.
        parts=[]
        for line in str(text).splitlines():
            line=line.strip()
            while len(line)>350:
                split=line.rfind(" ",0,350)
                if split<100: split=350
                parts.append(line[:split]);line=line[split:].strip()
            if line: parts.append(line)
        output=[]
        with torch.inference_mode():
            for part in parts:
                encoded=_tokenizer(part,return_tensors="pt",truncation=True,max_length=512)
                generated=_model.generate(**encoded,forced_bos_token_id=_tokenizer.get_lang_id("ko"),
                                          max_new_tokens=256,num_beams=2)
                output.append(_tokenizer.batch_decode(generated,skip_special_tokens=True)[0])
        translated="\n".join(output)
        # Common art-school terminology can be corrected without changing numbers.
        if re.search(r"expression plastique|épreuve plastique",text,re.I):
            translated=translated.replace("플라스틱 표현","조형 표현").replace("플라스틱 시험","조형 시험")
        if re.search(r"jury",text,re.I):
            translated=re.sub(r"교사 심판에(?:게)?","교사 심사위원단에게",translated)
            translated=translated.replace("심사위원단에 제시","심사위원단에게 제시")
        return translated

class Engine:
    """Keep native ML code outside the web server process."""
    def __init__(self): self.proc=None
    def close(self):
        if self.proc and self.proc.poll() is None:
            self.proc.terminate()
            try: self.proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self.proc.kill();self.proc.wait()
        self.proc=None
    def run(self,text):
        if not self.proc or self.proc.poll() is not None:
            self.proc=subprocess.Popen([sys.executable,str(Path(__file__).resolve()),"--stdio"],
              stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True,bufsize=1)
        try:
            self.proc.stdin.write(json.dumps({"text":text},ensure_ascii=False)+"\n");self.proc.stdin.flush()
            if not select.select([self.proc.stdout],[],[],180)[0]: raise RuntimeError("로컬 번역 시간 초과")
            line=self.proc.stdout.readline()
            if not line: raise RuntimeError("로컬 번역 프로세스가 종료되었습니다")
            result=json.loads(line)
            if result.get("error"): raise RuntimeError(result["error"])
            return result["translation"]
        except Exception:
            self.close();raise

def serve_stdio():
    for line in sys.stdin:
        try:
            request=json.loads(line)
            with contextlib.redirect_stdout(sys.stderr): result=translate(request["text"])
            reply={"translation":result}
        except Exception as e: reply={"error":str(e)[:300]}
        print(json.dumps(reply,ensure_ascii=False),flush=True)

def schedule(c, candidate_id, payload):
    if not payload.get("ko") and payload.get("quote"):
        c.execute("INSERT OR IGNORE INTO local_translation_jobs(candidate_id,state,attempts) VALUES(?,'pending',0)",(candidate_id,))

def worker(a):
    engine=Engine()
    while not a.STOP.is_set():
        try:
            if not available():
                a.STOP.wait(30);continue
            with a.connect() as c:
                c.execute("""UPDATE local_translation_jobs SET state='skipped' WHERE state='pending'
                  AND candidate_id IN (SELECT id FROM candidates WHERE status!='review')""")
                row=c.execute("""SELECT j.candidate_id,c.data FROM local_translation_jobs j
                  JOIN candidates c ON c.id=j.candidate_id
                  WHERE j.state='pending' AND c.status='review' ORDER BY j.rowid LIMIT 1""").fetchone()
                if not row: pass
                else:
                    c.execute("UPDATE local_translation_jobs SET state='running',attempts=attempts+1 WHERE candidate_id=?",
                              (row["candidate_id"],))
            if not row:
                a.STOP.wait(10);continue
            data=json.loads(row["data"])
            try:
                translated=engine.run(data["quote"])
                if not translated.strip(): raise RuntimeError("빈 번역 결과")
                with a.connect() as c:
                    current=c.execute("SELECT data,status FROM candidates WHERE id=?",(row["candidate_id"],)).fetchone()
                    latest=json.loads(current["data"])
                    if current["status"]=="review" and not latest.get("ko"):
                        latest.update({"ko":translated,"translationMethod":"local_m2m100","translationStatus":"draft"})
                        nums=lambda s:sorted(re.findall(r"\d+",s))
                        if nums(data["quote"])!=nums(translated): latest["translationWarning"]="숫자와 날짜를 원문과 대조하세요"
                        c.execute("UPDATE candidates SET data=? WHERE id=?",(a.dump(latest),row["candidate_id"]))
                    c.execute("UPDATE local_translation_jobs SET state='done',error=NULL WHERE candidate_id=?",(row["candidate_id"],))
            except Exception as e:
                with a.connect() as c:
                    c.execute("UPDATE local_translation_jobs SET state='error',error=? WHERE candidate_id=?",
                              (str(e)[:300],row["candidate_id"]))
        except Exception as e:
            print("Local translation:",str(e)[:200],flush=True)
            a.STOP.wait(15)
    engine.close()

def queue_existing(c, limit=100):
    rows=c.execute("""SELECT id,data FROM candidates WHERE status='review'
      AND coalesce(json_extract(data,'$.ko'),'')=''
      AND NOT EXISTS(SELECT 1 FROM local_translation_jobs j WHERE j.candidate_id=candidates.id)
      ORDER BY rowid DESC LIMIT ?""",(limit,)).fetchall()
    for row in rows: schedule(c,row["id"],json.loads(row["data"]))
    c.execute("UPDATE local_translation_jobs SET state='pending',error=NULL WHERE state='error' AND attempts<3")
    return len(rows)

def status(c):
    counts={r[0]:r[1] for r in c.execute("SELECT state,count(*) FROM local_translation_jobs GROUP BY state")}
    error=c.execute("SELECT error FROM local_translation_jobs WHERE state='error' ORDER BY rowid DESC LIMIT 1").fetchone()
    return {"available":available(),"jobs":counts,"lastError":error[0] if error else None}

if __name__=="__main__" and "--stdio" in sys.argv:
    serve_stdio()
