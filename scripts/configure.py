"""Apply administrator-maintained public configuration before collection."""
import json,re
from pathlib import Path
from urllib.parse import urlsplit,parse_qsl
from monitor import ROOT,STATE,digest
import fetch
cfg=json.loads((ROOT/'settings.json').read_text());state=json.loads(STATE.read_text())
schools={s['id']:s for s in state['schools']}
def url_ok(u):
 p=urlsplit(u)
 return p.scheme=='https' and p.hostname and not p.username and not p.password and not p.query and not p.fragment
for s in cfg.get('newSchools',[]):
 if not re.fullmatch(r'[a-z0-9-]+',s.get('id','')) or not all(s.get(k) for k in ('officialName','acronym','koreanName','city','homepage')) or not url_ok(s['homepage']):
  raise ValueError('새 학교에 공식 명칭, 약칭, 한국어 별칭, 도시, HTTPS 홈페이지가 필요합니다')
 if s['id'] in schools:
  schools[s['id']].update(s)
 else:
  state['schools'].append(s);schools[s['id']]=s
sources={s['url']:s for s in state['sources']}
for s in state['schools']:
 url=s.get('homepage')
 if url and url_ok(url) and url not in sources:
  src={'id':digest(url)[:24],'schoolId':s['id'],'url':url,'kind':'discovery','enabled':True,'title':'공식 홈페이지','authority':s['officialName']}
  state['sources'].append(src);sources[url]=src
for item in cfg.get('sources',[]):
 sid=item.get('schoolId');url=item.get('url','')
 if sid not in schools or not url_ok(url) or not fetch.same_site(urlsplit(url).hostname,urlsplit(schools[sid]['homepage']).hostname):
  raise ValueError('출처는 해당 학교의 공식 HTTPS 주소여야 합니다')
 if url not in sources:
  src={'id':digest(url)[:24],'schoolId':sid,'url':url,'kind':'pdf' if urlsplit(url).path.lower().endswith('.pdf') else 'admissions',
       'enabled':True,'title':item.get('title','입학 안내'),'authority':schools[sid]['officialName']}
  state['sources'].append(src);sources[url]=src
STATE.write_text(json.dumps(state,ensure_ascii=False,separators=(',',':')))
