/* Present related evidence together without altering the stored originals. */
const categoryNames=['학력 조건','지원 자격','어학 조건','제출 서류','포트폴리오','실기 시험','필기 시험','면접','지원 일정','등록금 및 지원비'];
function admissionCategory(value){
 const v=String(value||'').trim();
 if(/학력|학위/.test(v))return '학력 조건';
 if(/지원 자격|외국인 지원|지원 대상/.test(v))return '지원 자격';
 if(/프랑스어|어학|언어/.test(v))return '어학 조건';
 if(/포트폴리오/.test(v))return '포트폴리오';
 if(/실기/.test(v))return '실기 시험';
 if(/필기/.test(v))return '필기 시험';
 if(/면접|구술/.test(v))return '면접';
 if(/서류/.test(v))return '제출 서류';
 if(/비용|등록금|지원비|전형료/.test(v))return '등록금 및 지원비';
 if(/지원 시작|지원 마감|지원 일정|전형 일정|Parcoursup 마감|등록 마감|시험 예약|전형 종료|결과 발표|합격 발표/.test(v))return '지원 일정';
 return v||'기타';
}
function admissionYear(r){
 if(r.session!==null&&r.session!==undefined&&r.session!==''){
  let m=String(r.session).match(/^(\d{4})(?:\s*[/–-]\s*(?:\d{4}|\d{2}))?$/);
  if(m)return Number(m[1]);
 }
 let fr=r.fr||r.quote||'';
 if(/\b2027\s*[/–-]\s*(?:2028|28)\b|(?:rentrée|session|année universitaire|année scolaire)\s+(?:de\s+)?2027\b/i.test(fr))return 2027;
 if(/\b2026\s*[/–-]\s*(?:2027|27)\b/i.test(fr))return 2026;
 if(/\b2025\s*[/–-]\s*(?:2026|26)\b/i.test(fr))return 2025;
 return null;
}
function admissionRows(id){
 const facts=data.facts.filter(x=>x.schoolId===id).map(x=>({...x,recordType:'fact'}));
 const candidates=data.candidates.filter(x=>x.schoolId===id&&x.status!=='reviewed'&&!x.supersededBy).map(x=>({...x,recordType:'candidate',fr:x.quote}));
 return [...facts,...candidates].map(x=>({...x,year:admissionYear(x),group:admissionCategory(x.category)}));
}
function evidenceFor(r){
 const e=[...(r.evidence||[])];
 if(r.sourceId&&!e.some(x=>x.sourceId===r.sourceId))e.push({sourceId:r.sourceId,page:r.page,checkedAt:r.checkedAt||r.at});
 return e;
}
function admissionEntry(records){
 const r=records[0],evidence=new Map();
 for(const item of records)for(const e of evidenceFor(item))if(!evidence.has(e.sourceId+':'+(e.page||'')))evidence.set(e.sourceId+':'+(e.page||''),e);
 const actions=records.map(x=>'<div class="admission-record"><div class="verify">'+h(x.recordType==='fact'?'등록 정보':'수집 후보')+' · '+h(x.year||'학년도 미확인')+' · '+h(x.scope||'전형 범위 미확인')+' · '+h(stamp(x.verifiedAt||x.checkedAt||x.at))+'</div>'+
 '<details><summary>원문 및 변경 이력</summary>'+(x.sourceContext?'<p lang="fr">'+h(x.sourceContext)+'</p>':'')+'<p lang="fr">'+h(x.fr||'원문 미등록')+'</p><p>'+h(safeKo(x)||'번역 검토 대기')+'</p>'+
 '<div class="admission-sources">'+evidenceFor(x).map(e=>sourceBlock(e.sourceId,e.page,e.checkedAt)).join('')+'</div>'+(x.history||[]).map(v=>'<p>'+h(stamp(v.at))+' · '+h(safeHistory(v.before?.ko)||'최초 등록')+' → '+h(safeHistory(v.after?.ko))+'</p>').join('')+
 '</details><div class="ext-links">'+(x.recordType==='fact'?issueLink('정보 수정','기존 정보 수정',x.schoolId||'national',x.id)+issueLink('번역 수정','번역 수정',x.schoolId||'national',x.id):issueLink('검토 및 승인','검토 완료 및 승인',x.schoolId||'national',x.id))+'</div></div>').join('');
 return '<div class="admission-entry"><div class="fact-heading"><p class="fact-core">'+h(safeKo(r)||'한국어 번역 검토 대기')+'</p>'+badge(displayStatus(r))+'</div>'+
 (r.aiAnalysis?.validation==='passed'?'<p class="verify">AI 정리 초안 · 관리자 검토 필요</p><p>'+h(r.aiAnalysis.result.summary)+'</p>':'')+
 (!safeKo(r)&&r.fr?'<p lang="fr">'+h(r.fr)+'</p>':'')+
 '<details class="admission-sources"><summary>관련 출처 '+evidence.size+'개</summary>'+[...evidence.values()].map(e=>sourceBlock(e.sourceId,e.page,e.checkedAt)).join('')+'</details>'+
 '<details><summary>원문·검토 기록'+(records.length>1?' · '+records.length+'건':'')+'</summary>'+actions+'</details></div>';
}
function admissionGroups(rows){
 const groups=new Map();
 for(const r of rows){
  if(!groups.has(r.group))groups.set(r.group,new Map());
  let entries=groups.get(r.group),key=r.date?[r.date,r.endDate||'',r.category,r.scope||'unknown',r.dateQualifier||''].join('|'):norm(r.fr||r.ko||r.id)+'|'+(r.scope||'');
  if(!entries.has(key))entries.set(key,[]);
  entries.get(key).push(r);
 }
 return [...groups].sort((a,b)=>{
  let ai=categoryNames.indexOf(a[0]),bi=categoryNames.indexOf(b[0]);
  return (ai<0?99:ai)-(bi<0?99:bi)||a[0].localeCompare(b[0],'ko');
 }).map(([label,entries])=>{
  let list=[...entries.values()].map(xs=>xs.sort((a,b)=>(b.status==='confirmed')-(a.status==='confirmed')||String(b.verifiedAt||b.at||'').localeCompare(String(a.verifiedAt||a.at||''))));
  list.sort((a,b)=>(b[0].status==='confirmed')-(a[0].status==='confirmed'));
  return '<article class="admission-group"><h3>'+h(label)+'</h3>'+
  (list.length>1?'<p class="map-note">출처별 내용 또는 전형 범위가 다릅니다. 각 근거를 비교해 주세요.</p>':'')+
  list.map(admissionEntry).join('')+'</article>';
 }).join('');
}
function groupedAdmissions(id){
 const rows=admissionRows(id),held=r=>r.quality&&(r.quality.blocked||r.quality.sourceCheck?.state!=='matched'),
 current=rows.filter(r=>r.year===2027&&r.status!=='historical'&&r.change!=='removed'&&!held(r)),
 review=rows.filter(r=>r.year===2027&&r.status!=='historical'&&r.change!=='removed'&&held(r)),
 past=rows.filter(r=>r.year!==null&&r.year!==2027||r.status==='historical'||r.change==='removed'),
 unknown=rows.filter(r=>r.year===null&&r.status!=='historical'&&r.change!=='removed');
 const archive=(label,key,n)=>'<details class="admission-archive" data-admission-archive="'+key+'" data-school="'+h(id)+'"><summary>'+h(label)+' · '+n+'건</summary><div class="archive-body"></div></details>';
 return '<div class="admission-intro">2027/2028학년도 자료를 우선 표시합니다. 출처별 내용과 검토 상태를 확인하세요.</div>'+
 (current.length?admissionGroups(current):'<div class="empty">2027/2028학년도 확인 자료가 없습니다.</div>')+
 (review.length?archive('원문·번역 검토 보류','quality',review.length):'')+
 (past.length?archive('과거·삭제 자료 참고','past',past.length):'')+
 (unknown.length?archive('학년도 미확인 자료','unknown',unknown.length):'');
}
document.addEventListener('toggle',e=>{
 const d=e.target;if(!d.matches?.('[data-admission-archive]')||!d.open)return;
 let body=d.querySelector('.archive-body');if(body.dataset.loaded)return;
 let rows=admissionRows(d.dataset.school).filter(r=>d.dataset.admissionArchive==='quality'?(r.year===2027&&r.status!=='historical'&&r.change!=='removed'&&r.quality&&(r.quality.blocked||r.quality.sourceCheck?.state!=='matched')):d.dataset.admissionArchive==='past'?(r.year!==null&&r.year!==2027||r.status==='historical'||r.change==='removed'):(r.year===null&&r.status!=='historical'&&r.change!=='removed'));
 body.innerHTML=admissionGroups(rows);body.dataset.loaded='1';
},true);

eventRows=function(){
 let raw=[...data.facts,...data.candidates.filter(c=>c.status!=='reviewed'&&!c.supersededBy).map(c=>({...c,evidence:evidenceFor(c)}))];
 let unique=new Map();
 for(let r of raw){
  if(r.quality&&(r.quality.blocked||r.quality.sourceCheck?.state!=='matched'))continue;
  if(admissionYear(r)!==2027||['historical','unpublished','inaccessible','not_found'].includes(r.status)||r.change==='removed'||r.estimated||r.inferred)continue;
  let start=r.startDate||r.date,end=r.endDate||r.startDate||r.date;
  if(!/^\d{4}-\d\d-\d\d$/.test(start||'')||!/^\d{4}-\d\d-\d\d$/.test(end||'')||end<start)continue;
  let kind=r.category||'기타',key=[r.schoolId||'national',kind,start,end,r.scope||''].join('|');
  let row={...r,start,end,kind,status:r.status||'review',evidence:evidenceFor(r)};
  if(!unique.has(key))unique.set(key,row);
  else{
   let old=unique.get(key),all=[...old.evidence,...row.evidence],seen=new Set();
   if(row.status==='confirmed'&&old.status!=='confirmed'){unique.set(key,row);old=row}
   old.evidence=all.filter(e=>{let k=e.sourceId+':'+(e.page||'');if(seen.has(k))return false;seen.add(k);return true});
  }
 }
 return [...unique.values()];
};
function endpointKind(kind,end){
 const root=kind==='지원 시작'||kind==='지원 마감'?'지원':
  kind==='제출 서류'||kind==='서류 제출'?'서류 제출':
  kind==='포트폴리오'?'포트폴리오 제출':
  kind==='등록 마감'?'등록':kind;
 if(end&&root==='지원')return '지원 마감';
 return root+(end?' 마감':' 시작');
}
function calendarTip(f){
 return [name(school(f.schoolId))+' · '+f.kind,f.start+(f.end!==f.start?' ~ '+f.end:'')+' '+(f.time||'시간 미확인'),safeKo(f)||f.fr||'',status[f.status]||f.status,...f.evidence.map(e=>src(e.sourceId)?.url).filter(Boolean)].join('\n');
}
calendar=function(){
 let rows=filteredEvents(),all=eventRows(),types=[...new Set(all.map(f=>f.kind))],statuses=[...new Set(all.map(f=>f.status))];
 let controls='<div class="ext-controls"><button class="ext-button" data-cal-mode="list">목록형</button><button class="ext-button" data-cal-mode="month">캘린더형</button>'+
 calSelect('school',[['all','전체 학교'],['national','Parcoursup'],...data.schools.map(s=>[s.id,name(s)])])+calSelect('type',[['all','전체 유형'],...types.map(x=>[x,x])])+calSelect('status',[['all','전체 상태'],...statuses.map(x=>[x,status[x]||x])])+'</div>';
 let body='';
 if(calendarMode==='list'){
  body='<div class="calendar-list">'+rows.sort((a,b)=>a.start.localeCompare(b.start)).map(f=>'<button class="cal-event" data-event="'+h(f.id)+'" data-tip="'+h(calendarTip(f))+'" style="--event-color:'+(mapColors[f.kind]||'#617768')+'">'+h(f.start)+(f.end!==f.start?' ~ '+h(f.end):'')+' · '+h(name(school(f.schoolId)))+' · '+h(f.kind)+' · '+h(safeKo(f)||'번역 검토 대기')+'</button>').join('')+'</div>';
 }else{
  const y=selectedMonth.getFullYear(),m=selectedMonth.getMonth(),first=new Date(y,m,1),offset=(first.getDay()+6)%7,start=new Date(y,m,1-offset),today=iso(new Date());
  body='<div class="ext-controls"><button class="ext-button" data-month="-1">← 이전</button><b>'+y+'년 '+(m+1)+'월</b><button class="ext-button" data-month="1">다음 →</button><button class="ext-button" data-today>오늘</button></div><div class="calendar-grid">'+['월','화','수','목','금','토','일'].map(x=>'<div class="cal-week">'+x+'</div>').join('');
  for(let i=0;i<42;i++){
   let d=new Date(start);d.setDate(start.getDate()+i);let key=iso(d),seen=new Set(),items='';
   for(let f of rows){
    if(key!==f.start&&key!==f.end)continue;
    let period=f.start!==f.end,isEnd=period&&key===f.end,label=period?endpointKind(f.kind,isEnd):f.kind;
    let k=[f.schoolId,label,key,f.scope||''].join('|');if(seen.has(k))continue;seen.add(k);
    let color=period?(isEnd?'#a74542':'#397d68'):(mapColors[f.kind]||'#617768');
    items+='<button class="cal-event '+(f.status!=='confirmed'?'draft':'')+'" style="--event-color:'+color+'" data-event="'+h(f.id)+'" data-tip="'+h(calendarTip(f))+'">'+h(name(school(f.schoolId)))+'<br>'+h(label)+'</button>';
   }
   body+='<div class="cal-cell '+(d.getMonth()!==m?'outside ':'')+(key===today?'today':'')+'"><b>'+d.getDate()+'</b>'+items+'</div>';
  }
  body+='</div>';
 }
 return page('KEY DATES','전형 일정표','2027/2028학년도 입학 일정만 표시합니다. 기간은 시작일과 마감일에 표시하며 점선은 검토 필요 일정입니다.',controls+(rows.length?body:'<div class="empty">조건에 맞는 2027/2028학년도 일정이 없습니다.</div>'));
};
