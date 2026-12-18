"""One bounded, polite public-source monitoring pass. State is persisted in Git."""
import argparse, concurrent.futures, hashlib, json, os, re, threading, time, urllib.parse
from pathlib import Path
import fetch,quality

ROOT=Path(__file__).resolve().parents[1]
STATE=ROOT/'site/data/state.json'
BASE=ROOT/'monitor.json'
API='https://data.enseignementsup-recherche.gouv.fr/api/explore/v2.1/catalog/datasets/fr-esr-cartographie_formations_parcoursup/records'
LOCKS={}; MUTEX=threading.Lock()
BROWSER_SLOTS=threading.BoundedSemaphore(2)
BROWSER_COUNT=[0]
def now():
    return __import__('datetime').datetime.now(__import__('datetime').timezone.utc).isoformat(timespec='seconds')
def digest(s):return hashlib.sha256(s.encode()).hexdigest()
def quote_key(s):
    return re.sub(r'\s+',' ',__import__('unicodedata').normalize('NFKC',str(s))).strip().casefold()
def norm(s):return re.sub(r'[^a-z0-9]','',__import__('unicodedata').normalize('NFKD',s).encode('ascii','ignore').decode().lower())
def redact(s):
    return re.sub(r'[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|\b(?:\+33|0)[1-9](?:[ .-]?\d{2}){4}\b','[redacted]',s)
def lines(text):
    private=re.compile(r'mot de passe\s*[:=]|identifiant\s*[:=]|adresse personnelle|date de naissance|numéro de sécurité sociale',re.I)
    return list(dict.fromkeys(redact(x.strip())[:1500] for x in fetch.relevant(text).splitlines()
      if 12<=len(x.strip())<=1500 and not private.search(x)))[:300]
def lock_for(url):
    host=urllib.parse.urlsplit(url).hostname
    with MUTEX:return LOCKS.setdefault(host,threading.Lock())
def read(src):
    with lock_for(src['url']):
        for attempt in range(2):
            try:
                try:doc=fetch.read_document(src['url'])
                except ValueError as e:
                    if '텍스트가 없습니다' not in str(e):raise
                    doc=None
                if doc is None or (doc['mime'] in ('text/html','application/xhtml+xml') and len(doc['text'])<160):
                    if os.environ.get('ENABLE_PLAYWRIGHT')=='1' and src.get('kind') not in ('pdf','attachment'):
                        with MUTEX:
                            allowed=BROWSER_COUNT[0]<20
                            if allowed:BROWSER_COUNT[0]+=1
                        if allowed:
                            with BROWSER_SLOTS: return fetch.browser_document(src['url'])
                    if doc is None:raise ValueError('본문 없음 · 수동 확인 필요')
                return doc
            except Exception as e:
                if attempt or getattr(e,'code',0) not in (429,500,502,503,504):raise
                time.sleep(3)
def api_records(schools):
    host=fetch.validate_url(API)
    results=[]
    for year in (2027,2026):
        for offset in range(0,2000,100):
            q=urllib.parse.urlencode({'where':f'annee={year} AND (search(etab_nom, "art") OR search(etab_nom, "design"))','limit':100,'offset':offset})
            body,_,_,_=fetch.request_bytes(API+'?'+q,host)
            data=json.loads(body)
            for rec in data.get('results',[]):
                name=norm(str(rec.get('etab_nom') or ''))
                matches=[s for s in schools if (len(norm(s.get('officialName','')))>=12 and norm(s['officialName']) in name) or
                    (len(norm(s.get('acronym','')))>=4 and norm(s['acronym']) in name and norm(s.get('city','')) and norm(s['city']) in name)]
                if len(matches)!=1 or not rec.get('code_formation') or not rec.get('etab_uai'):continue
                quote=rec.get('fl') or rec.get('nm') or ''
                if isinstance(quote,list):quote=' · '.join(quote)
                if not quote:continue
                quote=str(quote)
                code=str(rec['code_formation']).replace("'","''");uai=str(rec['etab_uai']).replace("'","''")
                url=API+'?'+urllib.parse.urlencode({'where':f"code_formation='{code}' AND etab_uai='{uai}' AND annee={year}",'limit':100})
                direct=rec.get('fiche') or ''
                direct=direct if isinstance(direct,str) and direct.startswith('https://') and (urllib.parse.urlsplit(direct).hostname or '').endswith('.parcoursup.gouv.fr') else ''
                results.append((matches[0]['id'],year,quote,url,direct))
            if offset+100>=data.get('total_count',0):break
    return results
MONTHS={m:i+1 for i,m in enumerate(('janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'))}
def dated_event(text):
    # Only explicit French dates with a year are eligible for the calendar.
    pattern=r'\b(\d{1,2})(?:er)?(?:\s+(?:au|à)\s+(\d{1,2})(?:er)?)?\s+('+'|'.join(MONTHS)+r')\s+(202[5-9])\b'
    m=re.search(pattern,text,re.I)
    if not m:return {}
    import datetime
    try:
        day,end,month,year=m.groups();month=MONTHS[month.lower()]
        start=datetime.date(int(year),month,int(day)).isoformat()
        result={'date':start}
        if end:
            finish=datetime.date(int(year),month,int(end)).isoformat()
            if finish<start:return {}
            result['endDate']=finish
        if re.search(r'avant le|avant la',text,re.I):result['dateQualifier']='before'
        return result
    except (ValueError,KeyError):return {}
def main():
    p=argparse.ArgumentParser();p.add_argument('--minutes',type=int,default=75);p.add_argument('--no-api',action='store_true');p.add_argument('--limit',type=int,default=10000);p.add_argument('--school',default='all');p.add_argument('--include-disabled',action='store_true')
    args=p.parse_args()
    if args.school!='all' and args.school not in {s['id'] for s in json.loads(STATE.read_text())['schools']}:raise ValueError('Unknown school')
    state=json.loads(STATE.read_text()); base=json.loads(BASE.read_text()) if BASE.exists() else {}
    cfg=json.loads((ROOT/'settings.json').read_text()) if (ROOT/'settings.json').exists() else {}
    sources=state['sources']; byid={s['id']:s for s in sources}; byurl={s['url']:s for s in sources}
    known={(c.get('sourceId'),digest(c.get('quote',''))):c for c in state['candidates']}
    for c in state['candidates']:
        for e in c.get('evidence',[]):
            known[(e.get('sourceId'),digest(c.get('quote','')))]=c
    published={}
    for f in state['facts']:
        if f.get('session')==2027 and f.get('fr'):
            published[(f.get('schoolId'),quote_key(f['fr']))]=f
    equivalent={}
    for c in state['candidates']:
        if c.get('method','crawler')=='crawler' and c.get('change')!='removed':
            k=(c.get('schoolId'),c.get('category'),c.get('session'),quote_key(c.get('quote','')))
            equivalent.setdefault(k,c)
    stamp=now(); start=time.monotonic()
    stats={'at':stamp,'checked':0,'ok':0,'failed':0,'new':0,'changed':0,'removed':0,'apiError':None}
    def candidate(src,quote,change,page=None,session=None,method='crawler',direct=None,before=None):
        reviewed=published.get((src.get('schoolId'),quote_key(quote)))
        if reviewed and session==reviewed.get('session') and change!='removed':
            if not any(e.get('sourceId')==src['id'] for e in reviewed.get('evidence',[])):
                reviewed.setdefault('evidence',[]).append({'sourceId':src['id'],'page':page,'checkedAt':stamp})
                state['history'].append({'at':stamp,'sourceId':src['id'],'change':'linked_source','factId':reviewed['id']})
            return
        key=(src['id'],digest(quote))
        if key in known and change!='removed':return
        category='교육과정' if method=='official_api' else fetch.classify(quote)
        ek=(src.get('schoolId'),category,session,quote_key(quote))
        prior=equivalent.get(ek) if method=='crawler' and change!='removed' and src.get('schoolId') else None
        if prior:
            if src['id']!=prior.get('sourceId') and not any(e.get('sourceId')==src['id'] and e.get('page')==page for e in prior.get('evidence',[])):
                prior.setdefault('evidence',[]).append({'sourceId':src['id'],'page':page,'checkedAt':stamp})
                state['history'].append({'at':stamp,'sourceId':src['id'],'change':'linked_source','candidateId':prior['id']})
            known[key]=prior
            return
        cid=digest(src['id']+'|'+change+'|'+quote+'|'+stamp)[:24]
        c={'id':cid,'schoolId':src.get('schoolId'),'sourceId':src['id'],'quote':quote,'ko':'',
           'category':'교육과정' if method=='official_api' else fetch.classify(quote),'session':session,
           'page':page,'at':stamp,'checkedAt':stamp,'status':'review','change':change,'method':method}
        if method=='crawler' and change!='removed':c.update(dated_event(quote))
        if direct:c['directPage']=direct
        if before:c['before']=before
        c['quality']=quality.inspect(c,src,{'state':'matched','at':stamp,'sourceId':src['id']})
        state['candidates'].append(c);known[key]=c;stats[change]+=1
        if method=='crawler' and change!='removed':equivalent[ek]=c
        state['history'].append({'at':stamp,'sourceId':src['id'],'change':change,'candidateId':cid})
    def add_source(sid,url,title,kind):
        if url in byurl:return byurl[url]
        src={'id':digest(url)[:24],'schoolId':sid,'url':url,'title':redact(title[:180]),'authority':'학교 공식 사이트','kind':kind,'enabled':True}
        sources.append(src);byurl[url]=src;byid[src['id']]=src;return src
    if not args.no_api:
        try:
            for school,year,quote,url,direct in api_records(state['schools']):
                if args.school!='all' and school!=args.school:continue
                src=add_source(school,url,'Parcoursup 공식 과정 API','opendata_record')
                src['enabled']=False
                src['authority']='Ministère de l’Enseignement supérieur'
                candidate(src,quote,'new',session=year,method='official_api',direct=direct)
        except Exception as e:stats['apiError']=str(e)[:160]
    # API records are fetched via the documented endpoint above, not HTML crawling.
    queue=[s for s in sources if s.get('enabled') and (args.include_disabled or s.get('schoolId') not in cfg.get('disabledSchools',[])) and s['id'] not in cfg.get('disabledSourceIds',[]) and s.get('kind') not in ('opendata','opendata_record')]
    if args.school!='all':queue=[s for s in queue if s.get('schoolId')==args.school]
    queue.sort(key=lambda s:(state['checks'].get(s['id'],{}).get('at',''),s.get('schoolId') or ''))
    # Prioritize national and school homepages, then rotate through older subpages.
    queue.sort(key=lambda s: 0 if s.get('kind') in ('discovery','parcoursup') else 1)
    discovery_count={}
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        # Submit in small batches so the time budget also bounds queued work.
        for pos in range(0,min(len(queue),args.limit),12):
            if time.monotonic()-start>args.minutes*60:break
            batch=queue[pos:pos+12]
            futures={pool.submit(read,s):s for s in batch}
            for future in concurrent.futures.as_completed(futures):
                src=futures[future];sid=src['id'];stats['checked']+=1
                try:
                    doc=future.result(); current=lines(doc['text'])
                    hashes={digest(x):x for x in current}
                    old=base.get(sid)
                    before=set(old.get('lines',[])) if old else set()
                    after=set(hashes)
                    if not old or before!=after:
                        if src['kind']!='discovery':
                            for key in sorted(after-before)[:12]:
                                quote=hashes[key]
                                page=next((p['page'] for p in doc['pages'] if quote in p['text']),None)
                                yrs=set(re.findall(r'(?:rentrée|année universitaire|année scolaire|session)\s+(?:de\s+)?(202[567])\b',quote,re.I))
                                candidate(src,quote,'changed' if old and before-after else 'new',page,int(next(iter(yrs))) if len(yrs)==1 else None)
                            if old:
                                for key in sorted(before-after)[:12]:
                                    previous=known.get((sid,key))
                                    if previous:candidate(src,previous['quote'],'removed',previous.get('page'),previous.get('session'),before=previous['quote'])
                        base[sid]={'lines':sorted(after),'documentHash':doc['hash']}
                    elif old:old['documentHash']=doc['hash']
                    state['checks'][sid]={'at':stamp,'state':'ok','changed':bool(old and before!=after)}
                    stats['ok']+=1
                    if src.get('schoolId'):
                        host=urllib.parse.urlsplit(src['url']).hostname
                        for link in doc['links']:
                            url=link['url'];p=urllib.parse.urlsplit(url)
                            if not p.hostname or not fetch.same_site(p.hostname,host) or p.scheme!='https' or p.query or url in byurl:continue
                            if not re.search(r'admission|concours|inscription|parcoursup|candidature|entrée|portfolio',link['label']+' '+p.path,re.I):continue
                            school=src['schoolId']
                            if discovery_count.get(school,0)>=3:break
                            add_source(school,url,link['label'] or url,'pdf' if p.path.lower().endswith('.pdf') else 'admissions')
                            discovery_count[school]=discovery_count.get(school,0)+1
                except Exception as e:
                    state['checks'][sid]={'at':stamp,'state':'inaccessible','reason':str(e)[:180]}
                    stats['failed']+=1
    stats['remaining']=max(0,len(queue)-stats['checked'])
    stats['scope']=args.school
    if args.school=='all':state['lastRun']=stats
    else:state['lastSchoolRun']=stats
    # Atomic files keep the prior published dataset intact if writing fails.
    for path,value in [(BASE,base),(STATE,state)]:
        tmp=path.with_suffix('.tmp');tmp.write_text(json.dumps(value,ensure_ascii=False,separators=(',',':')));tmp.replace(path)
    print(json.dumps(stats,ensure_ascii=False),flush=True)
if __name__=='__main__':main()
