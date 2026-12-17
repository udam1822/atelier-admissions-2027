"""Apply explicitly approved GitHub administrator reviews, retaining revisions."""
import json,datetime,re
from monitor import ROOT,STATE,now,digest
state=json.loads(STATE.read_text());reviews=json.loads((ROOT/'reviews.json').read_text())
done=set(state.get('reviewProcessed',[]));candidates={c['id']:c for c in state['candidates']}
facts={f['id']:f for f in state['facts']}
for r in reviews:
 rid=r.get('id','')
 if not re.fullmatch(r'[a-zA-Z0-9_-]{1,80}',rid):raise ValueError('검토 ID 필요')
 if rid in done:continue
 c=candidates.get(r.get('candidateId'))
 if not c or not r.get('ko','').strip() or r.get('session') not in (2025,2026,2027) or r.get('approved') is not True:
  raise ValueError('후보, 번역, 학년도 및 승인 확인이 필요합니다')
 existing=facts.get(r.get('factId'))
 if r.get('factId') and (not existing or existing['schoolId']!=c.get('schoolId')):raise ValueError('수정 대상 학교 불일치')
 date=r.get('date')
 if date:datetime.date.fromisoformat(date)
 fid=existing['id'] if existing else digest('review:'+rid)[:24]
 before={k:v for k,v in existing.items() if k not in ('history','evidence')} if existing else None
 f={'id':fid,'schoolId':c.get('schoolId'),'title':r.get('category') or c.get('category'),'category':r.get('category') or c.get('category'),
    'ko':r['ko'].strip(),'fr':c['quote'],'status':'historical' if r['session']<2027 else 'confirmed',
    'session':r['session'],'verifiedAt':now(),'origin':'github_review','evidence':[{'sourceId':c['sourceId'],'page':c.get('page'),'checkedAt':c.get('checkedAt') or c['at']}],
    'history':existing.get('history',[]) if existing else []}
 if date:f['date']=date
 after={k:v for k,v in f.items() if k not in ('history','evidence')}
 f['history'].insert(0,{'at':now(),'before':before,'after':after})
 if existing:existing.clear();existing.update(f)
 else:state['facts'].append(f);facts[fid]=f
 c['status']='reviewed';done.add(rid)
state['reviewProcessed']=sorted(done)
STATE.write_text(json.dumps(state,ensure_ascii=False,separators=(',',':')))
