"""Apply a structured issue form after the workflow checks repository write access."""
import json,os,re,datetime,hashlib
from pathlib import Path
from urllib.parse import urlsplit,parse_qsl
from monitor import ROOT,STATE,now,digest
import fetch
event=json.loads(Path(os.environ['GITHUB_EVENT_PATH']).read_text())
issue=event['issue'];body=issue.get('body') or ''
fields={}
for m in re.finditer(r'(?ms)^### ([^\n]+)\n\n(.*?)(?=^### |\Z)',body):
 fields[m.group(1).strip()]=m.group(2).strip()
def field(k):
 v=fields.get(k,'');return '' if v in ('_No response_','No response') else v
action=field('작업 종류');sid=field('학교').split(' | ')[0];ref=field('정보 ID')
url=field('공식 출처 URL');year=field('학년도');category=field('입시 항목')
fr=field('프랑스어 원문');ko=field('한국어 번역');note=field('확인 메모')
date=field('일정 날짜');end=field('종료 날짜');clock=field('시간')
state=json.loads(STATE.read_text());schools={s['id']:s for s in state['schools']}
if sid=='national':sid=None
if sid is not None and sid not in schools:raise ValueError('학교 선택을 확인하세요')
u=urlsplit(url);home=urlsplit(schools[sid].get('homepage','')).hostname or '' if sid else ''
host=(u.hostname or '').removeprefix('www.');home=home.removeprefix('www.')
if u.scheme!='https' or u.username or u.password or any(k not in ('g_ta_cod','g_ti_cod') or not v.isdigit() for k,v in parse_qsl(u.query)) or not (
 (home and (host==home or host.endswith('.'+home))) or host=='parcoursup.gouv.fr' or host.endswith('.parcoursup.gouv.fr') or host=='data.enseignementsup-recherche.gouv.fr'):
 raise ValueError('등록된 공식 출처 URL이 필요합니다')
if '개인정보가 없으며 공식 출처와 내용을 직접 확인했습니다.' not in field('공개 자료 확인'):raise ValueError('공개 자료 확인이 필요합니다')
file_name=field('등록 파일 이름');page_value=field('PDF 페이지');page=None
if file_name:
 if Path(file_name).name!=file_name:raise ValueError('파일 이름을 확인하세요')
 file=(ROOT/'manual-files'/file_name).resolve()
 if not file.is_relative_to((ROOT/'manual-files').resolve()) or not file.is_file() or file.stat().st_size>5_000_000:raise ValueError('파일 경로 또는 크기를 확인하세요')
 if file.suffix.lower()=='.pdf':
  from pypdf import PdfReader
  pages=PdfReader(file).pages
  if page_value:
   page=int(page_value)
   if not 1<=page<=len(pages):raise ValueError('PDF 페이지 범위 오류')
   fr=fr or (pages[page-1].extract_text() or '')[:12000]
  elif not fr:fr='\n'.join(p.extract_text() or '' for p in pages[:30])[:12000]
 elif file.suffix.lower() in ('.html','.htm'):
  from html.parser import HTMLParser
  class Text(HTMLParser):
   def __init__(self):super().__init__();self.parts=[]
   def handle_data(self,d):self.parts.append(d)
  parser=Text();parser.feed(file.read_text());fr=fr or ' '.join(parser.parts)[:12000]
 elif file.suffix.lower() in ('.png','.jpg','.jpeg'):
  import subprocess
  if not fr:fr=subprocess.run(['tesseract',str(file),'stdout','-l','fra+eng'],capture_output=True,text=True,check=True,timeout=120).stdout[:12000]
 else:raise ValueError('지원하지 않는 파일 형식')
if any(len(x)>12000 for x in (fr,ko,note)):raise ValueError('본문 길이 제한 초과')
if re.search(r'[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|mot de passe\s*[:=]|adresse personnelle\s*[:=]',fr+' '+ko+' '+note,re.I):raise ValueError('개인정보를 제거하세요')
for d in (date,end):
 if d:datetime.date.fromisoformat(d)
if end and (not date or end<date):raise ValueError('일정 기간을 확인하세요')
done=set(state.get('issueProcessed',[]));key=str(issue['number'])
if key in done:print('Already processed');raise SystemExit(0)
sources=state['sources'];src=next((s for s in sources if s['url']==url),None)
if not src:
 src={'id':digest(url)[:24],'schoolId':sid,'url':url,'kind':'manual','enabled':False,'authority':schools[sid]['officialName'] if sid else 'Parcoursup','title':'수동 확인 공식 출처'};sources.append(src)
c=next((c for c in state['candidates'] if c['id']==ref),None)
f=next((f for f in state['facts'] if f['id']==ref),None)
if ref and not c and not f and not (action=='접근 불가 확인' and any(x['id']==ref for x in sources)):raise ValueError('정보 ID를 찾을 수 없습니다')
if (c or f) and (c or f).get('schoolId')!=sid:raise ValueError('학교와 정보 ID가 다릅니다')
if action in ('직접 확인 완료','변경 없음','접근 불가 확인'):
 if not ref:raise ValueError('개별 정보 ID가 필요합니다')
 if c or f:
  item=c or f
  item['manualCheck']={'at':now(),'action':action,'sourceId':src['id'],'note':note}
  if c and action in ('직접 확인 완료','변경 없음') and c.get('status')!='reviewed':c['status']='checked'
 if action=='접근 불가 확인':
  state['checks'][src['id']]={'at':now(),'state':'inaccessible','reason':note or '관리자가 접근 불가로 확인'}
 state.setdefault('manualEvents',[]).append({'at':now(),'reference':ref,'schoolId':sid,'action':action,'sourceId':src['id'],'note':note})
elif action=='공식 출처 추가':
 if not sid or not home or not fetch.same_site(host,home) or src.get('schoolId')!=sid:raise ValueError('선택한 학교의 공식 출처 URL이 필요합니다')
 src.update(enabled=True,kind='pdf' if u.path.lower().endswith('.pdf') else 'admissions',authority=schools[sid]['officialName'],title='공식 입학 출처')
elif action in ('신규 정보 등록','PDF 또는 원문 등록'):
 if not fr:raise ValueError('프랑스어 원문이 필요합니다')
 cid=digest('issue:'+key)[:24]
 candidate={'id':cid,'schoolId':sid,'sourceId':src['id'],'quote':fr,'ko':ko,'category':category,'session':int(year) if year.isdigit() else None,
  'status':'review','change':'new','method':'manual','at':now(),'checkedAt':now(),'note':note}
 if page:candidate['page']=page
 if date:candidate['date']=date
 if end:candidate['endDate']=end
 if clock:candidate['time']=clock
 state['candidates'].append(candidate)
 print('candidate='+cid)
elif action in ('기존 정보 수정','번역 수정','검토 완료 및 승인','미공개 확인'):
 if not ref and action!='미공개 확인':raise ValueError('개별 정보 ID가 필요합니다')
 if not year.isdigit():raise ValueError('학년도를 선택하세요')
 original=fr or (c or f or {}).get('quote') or (f or {}).get('fr') or ''
 translation=ko or (c or f or {}).get('ko') or ''
 if action=='미공개 확인':
  if not note and not fr:raise ValueError('미공개 판단 근거를 원문 또는 메모에 입력하세요')
  original=fr
  translation=ko or '공식 출처에서 해당 학년도 정보 미공개 확인'
 elif not original or not translation:raise ValueError('원문과 검토된 번역이 필요합니다')
 if action=='번역 수정' and not f:raise ValueError('번역 수정은 기존 정보 ID가 필요합니다')
 if action in ('기존 정보 수정','번역 수정') and not f:raise ValueError('기존 정보 ID가 필요합니다')
 fid=f['id'] if f else digest('approved:'+key)[:24]
 before={k:v for k,v in f.items() if k not in ('history','evidence')} if f else None
 after={'id':fid,'schoolId':sid,'title':category,'category':category,'fr':original,'ko':translation,
  'session':int(year),'status':'unpublished' if action=='미공개 확인' else ('historical' if year!='2027' else 'confirmed'),
  'verifiedAt':now(),'origin':'github_review','evidence':[{'sourceId':src['id'],'checkedAt':now()}],
  'history':list(f.get('history',[])) if f else []}
 if page:after['evidence'][0]['page']=page
 if date:after['date']=date
 if end:after['endDate']=end
 if clock:after['time']=clock
 if note:after['note']=note
 after['history'].insert(0,{'at':now(),'before':before,'after':{k:v for k,v in after.items() if k not in ('history','evidence')}})
 if f:f.clear();f.update(after)
 else:state['facts'].append(after)
 if c:c['status']='reviewed'
else:raise ValueError('알 수 없는 작업 종류')
done.add(key);state['issueProcessed']=sorted(done)
tmp=STATE.with_suffix('.tmp');tmp.write_text(json.dumps(state,ensure_ascii=False,separators=(',',':')));tmp.replace(STATE)
