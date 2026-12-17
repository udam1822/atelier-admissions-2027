"""Daily scheduler gate and bounded administrator settings."""
import json,os,sys,datetime
from pathlib import Path
root=Path(__file__).resolve().parents[1]
path=root/'settings.json'
cfg=json.loads(path.read_text())
if sys.argv[1]=='due':
 state=json.loads((root/'site/data/state.json').read_text())
 at=(state.get('lastRun') or {}).get('at')
 days=cfg.get('intervalDays',1)
 today=datetime.datetime.now(datetime.timezone.utc).date()
 try: last=datetime.datetime.fromisoformat(at).date()
 except (ValueError,TypeError): last=None
 print('run='+str(last is None or (today-last).days>=days).lower())
elif sys.argv[1]=='update':
 mode=os.environ['MODE']
 if mode=='schedule-settings':
  days=int(os.environ['INTERVAL'])
  if days not in (1,2,7):raise ValueError('Unsupported interval')
  cfg['intervalDays']=days
 elif mode=='school-settings':
  school=os.environ['SCHOOL']
  schools={s['id'] for s in json.loads((root/'site/data/state.json').read_text())['schools']}
  if school not in schools:raise ValueError('Unknown school')
  disabled=set(cfg.get('disabledSchools',[]))
  if os.environ['ENABLED']=='off':disabled.add(school)
  elif os.environ['ENABLED']=='on':disabled.discard(school)
  else:raise ValueError('Unknown setting')
  cfg['disabledSchools']=sorted(disabled)
 else:raise ValueError('Unknown mode')
 path.write_text(json.dumps(cfg,ensure_ascii=False,indent=2)+'\n')
