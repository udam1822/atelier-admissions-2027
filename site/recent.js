/* Recent verified changes and separate crawler review candidates. */
(() => {
 const dialog=document.createElement('dialog');
 dialog.className='recent-dialog';
 dialog.setAttribute('aria-labelledby','recent-title');
 document.body.append(dialog);
 let tab='reviewed',limit=20,signature='',opened=false,signaturePending=false;
 const key='atelier-recent-seen-v1';
 const labels={reviewed_addition:'확인된 신규 정보',translation_corrected:'번역 수정',reviewed:'검토 완료',changed:'변경',new:'신규',removed:'삭제'};
 const verifiedKinds=new Set(['reviewed_addition','translation_corrected','reviewed','approved']);
 function entries(){
  const facts=new Map(data.facts.map(f=>[f.id,f]));
  const candidates=new Map(data.candidates.map(c=>[c.id,c]));
  return data.history.filter(e=>verifiedKinds.has(e.change)||(['new','changed','removed'].includes(e.change)&&e.candidateId))
   .map(e=>({...e,record:facts.get(e.factId)||candidates.get(e.candidateId)}))
   .filter(e=>e.record).sort((a,b)=>String(b.at).localeCompare(String(a.at)));
 }
 function paint(){
  const all=entries(), reviewed=all.filter(e=>verifiedKinds.has(e.change)), pending=all.filter(e=>!verifiedKinds.has(e.change));
  const rows=tab==='reviewed'?reviewed:pending;
  dialog.innerHTML='<div class="recent-head"><div><div class="eyebrow">RECENT UPDATES</div><h2 id="recent-title">최근 업데이트</h2></div><button class="plain-control" data-recent-close aria-label="닫기">✕</button></div>'+
   '<div class="recent-tabs"><button data-recent-tab="reviewed" aria-pressed="'+(tab==='reviewed')+'">확인 기록 '+reviewed.length+'</button><button data-recent-tab="pending" aria-pressed="'+(tab==='pending')+'">자동 수집 검토 '+pending.length+'</button></div>'+
   '<p class="recent-note">'+(tab==='reviewed'?'공식 출처 대조 및 검토 기록입니다.':'자동 수집 후보입니다. 검증된 입시정보로 간주하지 마세요.')+'</p>'+
   '<div class="recent-items">'+(rows.slice(0,limit).map(e=>{
    let r=e.record,s=src(e.sourceId)||evidenceForRecent(r);
    let ko=tab==='reviewed'?safeKo(r):'';
    return '<article class="recent-item"><div class="record-meta">'+h(stamp(e.at))+' · '+h(labels[e.change]||e.change)+'</div>'+
     '<a href="#school/'+encodeURIComponent(r.schoolId)+'" data-recent-close-link>'+h(name(school(r.schoolId)))+' · '+h(r.category)+'</a>'+
     '<p>'+h(ko||'원문 검토 필요')+'</p>'+
     (s?link(s.url,'직접 출처'):'')+
     '<details><summary>프랑스어 원문</summary><p lang="fr">'+h(r.fr||r.quote||'')+'</p></details></article>';
   }).join('')||'<p>표시할 기록이 없습니다.</p>')+'</div>'+
   (rows.length>limit?'<button class="plain-control" data-recent-more>더 보기</button>':'')+
   '<div class="recent-foot"><a href="#updates" data-recent-close-link>전체 변경 기록 보기 →</a><button class="plain-control" data-recent-close>닫기</button></div>';
 }
 function evidenceForRecent(r){return src(r.evidence?.[0]?.sourceId||r.sourceId)}
 function show(){if(!data)return;mark();tab=signaturePending?'pending':'reviewed';limit=20;paint();if(!dialog.open)dialog.showModal();}
 function mark(){try{localStorage.setItem(key,signature)}catch{}}
 dialog.addEventListener('close',mark);
 dialog.addEventListener('click',e=>{
  const b=e.target.closest('[data-recent-close],[data-recent-close-link],[data-recent-tab],[data-recent-more]');
  if(!b)return;
  if(b.hasAttribute('data-recent-close')||b.hasAttribute('data-recent-close-link'))dialog.close();
  else if(b.hasAttribute('data-recent-tab')){tab=b.dataset.recentTab;limit=20;paint()}
  else{limit+=20;paint()}
 });
 const trigger=document.createElement('button');trigger.className='plain-control recent-trigger';trigger.textContent='최근 업데이트';trigger.addEventListener('click',show);
 document.querySelector('.top-actions').prepend(trigger);
 const base=render;
 render=function(){
  base();
  if(!data)return;
  const all=entries(), latest=all[0];
  signaturePending=!!latest&&!verifiedKinds.has(latest.change);
  signature=latest?latest.at+'|'+latest.change+'|'+(latest.factId||latest.candidateId):'';
  if(route().split('/')[0]==='dashboard'&&signature&&!opened){
   let seen='';try{seen=localStorage.getItem(key)||''}catch{}
   if(seen!==signature){opened=true;show()}
  }
 };
})();
