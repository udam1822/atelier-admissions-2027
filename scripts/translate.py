"""Translate a bounded number of public review drafts using the offline model."""
import argparse,json,sys
from pathlib import Path
from local_translation import Engine,available
import quality
p=argparse.ArgumentParser();p.add_argument('--limit',type=int,default=25);p.add_argument('--candidate',default='');a=p.parse_args()
if not available():sys.exit('Local model is not installed')
path=Path(__file__).resolve().parents[1]/'site/data/state.json'
state=json.loads(path.read_text());engine=Engine();count=0
# Newest first. Keep historical sessions clearly labeled.
for c in reversed(state['candidates']):
    if count>=a.limit:break
    if a.candidate and c['id']!=a.candidate:continue
    since=json.loads((path.parents[2]/'settings.json').read_text()).get('translationSince','')
    if not a.candidate and since and c.get('at','')<since:continue
    if c.get('ko') or not c.get('quote') or c.get('change')=='removed':continue
    try:
        ko=engine.run(c['quote'])
        if ko:
            c.update(ko=ko,translationMethod='local_m2m100',translationStatus='draft')
            if sorted(__import__('re').findall(r'\d+',ko))!=sorted(__import__('re').findall(r'\d+',c['quote'])):
                c['translationWarning']='숫자와 날짜 원문 대조 필요'
            c['quality']=quality.inspect(c,source_result=(c.get('quality') or {}).get('sourceCheck'))
            count+=1
    except Exception as e:
        print('Translation stopped:',type(e).__name__,flush=True);break
engine.close()
tmp=path.with_suffix('.tmp');tmp.write_text(json.dumps(state,ensure_ascii=False,separators=(',',':')));tmp.replace(path)
print('Translated drafts:',count)
