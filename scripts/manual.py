"""Import administrator-reviewed public material from a GitHub pull request."""
import hashlib,json,re
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit, parse_qsl
from monitor import ROOT,STATE,now,digest,redact
import fetch
root=ROOT/'manual-files';root.mkdir(exist_ok=True)
path=ROOT/'manual.json'
entries=json.loads(path.read_text()) if path.exists() else []
state=json.loads(STATE.read_text());done=set(state.get('manualProcessed',[]))
schools={s['id']:s for s in state['schools']}
class HTML(HTMLParser):
 def __init__(self):super().__init__();self.text=[];self.skip=0
 def handle_starttag(self,t,a):
  if t in ('script','style','nav','form'):self.skip+=1
 def handle_endtag(self,t):
  if t in ('script','style','nav','form'):self.skip=max(0,self.skip-1)
 def handle_data(self,d):
  if not self.skip:self.text.append(d)
for e in entries:
 if not isinstance(e,dict) or e.get('schoolId') not in schools:raise ValueError('학교 ID를 확인하세요')
 u=urlsplit(e.get('url','')); home=urlsplit(schools[e['schoolId']].get('homepage',''))
 if u.scheme!='https' or not u.hostname or u.username or u.password or any(k not in ('g_ta_cod','g_ti_cod') or not v.isdigit() for k,v in parse_qsl(u.query)) or not (
    home.hostname and fetch.same_site(u.hostname,home.hostname) or
    u.hostname.endswith('.parcoursup.gouv.fr') or u.hostname=='www.parcoursup.gouv.fr'):
    raise ValueError('등록된 공식 HTTPS 출처 주소가 필요합니다')
 if e.get('publicConfirmed') is not True:raise ValueError('공개 자료 확인이 필요합니다')
 text=e.get('text','');page=None;page_texts=[]
 if e.get('file'):
  f=(root/e['file']).resolve()
  if not f.is_relative_to(root.resolve()) or not f.is_file() or f.stat().st_size>5_000_000:raise ValueError('파일 경로 또는 크기 오류')
  if f.suffix.lower()=='.pdf':
   from pypdf import PdfReader
   page_texts=[p.extract_text() or '' for p in PdfReader(f).pages[:30]]
   text='\n'.join(page_texts)
  elif f.suffix.lower() in ('.html','.htm'):
   parser=HTML();parser.feed(f.read_text());text='\n'.join(parser.text)
  elif f.suffix.lower() in ('.png','.jpg','.jpeg'):
   import subprocess
   text=subprocess.run(['tesseract',str(f),'stdout','-l','fra+eng'],capture_output=True,text=True,check=True,timeout=120).stdout
  else:raise ValueError('지원하지 않는 파일 형식')
 if not text.strip() or len(text)>30000:raise ValueError('공개 텍스트를 30,000자 이내로 입력하세요')
 text=redact(text.strip())
 key=digest(e['schoolId']+e['url']+text)
 if key in done:continue
 sid=digest(e['url'])[:24]
 if not any(s['id']==sid or s['url']==e['url'] for s in state['sources']):
  state['sources'].append({'id':sid,'schoolId':e['schoolId'],'url':e['url'],'kind':'manual','enabled':False,'title':'수동 확인 출처','authority':schools[e['schoolId']]['officialName']})
 else:sid=next(s['id'] for s in state['sources'] if s['id']==sid or s['url']==e['url'])
 for line in text.splitlines()[:100]:
  line=line.strip()[:1500]
  if len(line)<12:continue
  cid=digest(key+line)[:24]
  if any(c['id']==cid for c in state['candidates']):continue
  state['candidates'].append({'id':cid,'schoolId':e['schoolId'],'sourceId':sid,'quote':line,'ko':'','category':fetch.classify(line),
    'session':e.get('session') if e.get('session') in (2025,2026,2027) else None,'status':'review','change':'new','method':'manual','at':now(),'checkedAt':now(),'page':next((i+1 for i,t in enumerate(page_texts) if line in redact(t)),None)})
 state['history'].append({'at':now(),'sourceId':sid,'change':'manual'})
 done.add(key)
state['manualProcessed']=sorted(done)
STATE.write_text(json.dumps(state,ensure_ascii=False,separators=(',',':')))
