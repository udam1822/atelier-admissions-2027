"""Recheck every referenced public source, retaining all original records."""
import argparse,collections,concurrent.futures,json,sys,threading,urllib.parse
from pathlib import Path
from monitor import ROOT,STATE,now,lock_for
import fetch,quality
p=argparse.ArgumentParser();p.add_argument('--live',action='store_true');p.add_argument('--apply',action='store_true');p.add_argument('--report',default='');a=p.parse_args()
state=json.loads(STATE.read_text());sources={s['id']:s for s in state['sources']}
refs=collections.defaultdict(list)
records=state['facts']+state['candidates']
for r in records:
 ev=r.get('evidence') or ([{'sourceId':r['sourceId'],'page':r.get('page')}] if r.get('sourceId') else [])
 for e in ev:
  if e.get('sourceId') in sources:refs[e['sourceId']].append((r,e))
# Include an official homepage for schools without referenced records.
extra={}
for school in state['schools']:
 if not any(sources[sid].get('schoolId')==school['id'] for sid in refs):
  s=next((x for x in sources.values() if x.get('schoolId')==school['id'] and x.get('kind')=='discovery'),None)
  if s:extra[s['id']]=[]
refs.update(extra)
results={};matches={};lock=threading.Lock()
def check(sid):
 src=sources[sid];at=now()
 try:
  with lock_for(src['url']):
   if src.get('kind')=='opendata_record':
    host=fetch.validate_url(src['url'])
    body,_,_,_=fetch.request_bytes(src['url'],host)
    text=json.dumps(json.loads(body),ensure_ascii=False)
   else:text=fetch.read_document(src['url'])['text']
  per=[]
  for r,e in refs[sid]:
   quote=e.get('quote') or r.get('fr') or r.get('quote') or ''
   per.append((r,{'state':'matched' if quality.matches(quote,text) else 'not_found','at':at,'sourceId':sid}))
  return sid,{'state':'read','at':at,'records':len(per)},per
 except Exception as ex:
  return sid,{'state':'unavailable','at':at,'reason':str(ex)[:150]},[(r,{'state':'unavailable','at':at,'sourceId':sid,'reason':str(ex)[:150]}) for r,e in refs[sid]]
if a.live:
 with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
  for i,f in enumerate(concurrent.futures.as_completed([pool.submit(check,sid) for sid in refs]),1):
   sid,result,per=f.result();results[sid]=result
   for r,check_result in per:matches.setdefault(r['id'],[]).append(check_result)
   if i%25==0:print('Checked',i,'/',len(refs),flush=True)
for r in records:
 checks=matches.get(r['id'],[])
 best=next((x for x in checks if x['state']=='matched'),checks[0] if checks else None)
 sid=r.get('sourceId') or next((e.get('sourceId') for e in r.get('evidence',[])),None)
 r['quality']=quality.inspect(r,sources.get(sid),best)
summary={'at':now(),'schools':len(state['schools']),'records':len(records),'sourcesChecked':len(results),
 'sourceStates':dict(collections.Counter(v['state'] for v in results.values())),
 'recordStates':dict(collections.Counter(r['quality']['state'] for r in records)),
 'flags':dict(collections.Counter(flag for r in records for flag in r['quality']['flags'])),
 'blocked':sum(r['quality']['blocked'] for r in records)}
print(json.dumps(summary,ensure_ascii=False),flush=True)
if a.report:Path(a.report).write_text(json.dumps({'summary':summary,'sources':results},ensure_ascii=False,indent=2))
if a.apply:
 STATE.write_text(json.dumps(state,ensure_ascii=False,separators=(',',':')))
 (ROOT/'site/data/quality-report.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2))
