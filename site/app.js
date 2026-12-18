'use strict';
const app=document.querySelector('#app');
let data,config={},sources=new Map(),query='',compare=new Set(),mode='both',schoolLimit=20,updateLimit=30;
try{mode=localStorage.getItem('atelier-name-mode')||'both'}catch{}
if(!['both','ko','fr'].includes(mode))mode='both';
const h=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const safe=u=>{try{let x=new URL(u);return x.protocol==='https:'&&!x.username&&!x.password?x.href:'#'}catch{return '#'}};
const link=(u,t)=>'<a class="fact-source" target="_blank" rel="noopener noreferrer" href="'+h(safe(u))+'">'+h(t||u)+' ↗</a>';
const stamp=t=>t?new Date(t).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'기록 없음';
const status={confirmed:'확인 완료',review:'검토 필요',reviewed:'검토 승인',checked:'직접 확인',unpublished:'미공개',not_found:'확인 불가',historical:'과거 자료',inaccessible:'접근 불가',conflict:'출처 충돌',pending:'조사 대기'};
const badge=s=>'<span class="tag '+(s==='confirmed'?'confirmed':'unpublished')+'">'+h(status[s]||s||'검토 필요')+'</span>';
const school=id=>data.schools.find(s=>s.id===id);
const name=s=>!s?'Parcoursup':mode==='fr'?(s.officialName||s.koreanName):mode==='ko'?(s.koreanName||s.officialName):(s.koreanName||s.officialName);
const sub=s=>mode==='both'?[s.officialName,s.acronym,s.qualifier].filter(Boolean).join(' · '):mode==='ko'?[s.cityKo,s.qualifier].filter(Boolean).join(' · '):[s.acronym,s.city,s.qualifier].filter(Boolean).join(' · ');
const src=id=>sources.get(id);
const route=()=>decodeURIComponent(location.hash.slice(1)||'dashboard');
const page=(k,t,p,body)=>'<div class="page"><div class="section-head"><div><div class="eyebrow">'+h(k)+'</div><h1>'+h(t)+'</h1><p>'+h(p)+'</p></div></div>'+body+'</div>';
function safeKo(r){
 let t=r?.ko||'';
 if(r?.quality?.blocked||(r?.quality?.sourceCheck&&r.quality.sourceCheck.state!=='matched')||/박근혜|문재인|윤석열|이명박|김대중|노무현/.test(t))return '';
 return t;
}
function safeHistory(t){return /박근혜|문재인|윤석열|이명박|김대중|노무현/.test(t||'')?'번역 검토 보류':(t||'')}
function displayStatus(r){return r?.quality?.state==='needs_review'?'review':(r?.status||'review')}
function schoolProgress(id){
 if(school(id)?.admissionsNotice)return '모집 여부 확인 필요';
 let f=data.facts.filter(x=>x.schoolId===id&&x.session===2027);
 let c=data.candidates.filter(x=>x.schoolId===id&&x.session===2027&&x.change!=='removed');
 return f.some(x=>x.status==='confirmed'&&(!x.quality||(!x.quality.blocked&&x.quality.sourceCheck?.state==='matched')))?'2027 확인 완료':(f.length||c.length)?'2027 검토 중':'2027 확인 대기';
}
function card(s){return '<a class="school-card" href="#school/'+encodeURIComponent(s.id)+'"><div class="school-identity"><div class="school-name">'+h(name(s))+'</div><div class="school-french">'+h(sub(s))+'</div></div><div class="school-card-meta"><span class="school-city">'+h(s.cityKo||s.city)+'</span><span class="school-progress">'+h(schoolProgress(s.id))+'</span></div><span class="school-arrow" aria-hidden="true">↗</span></a>'}
function sourceBlock(id,page,at){let s=src(id);if(!s)return '<p>직접 출처 미등록</p>';
return '<div class="evidence"><b>'+h(s.authority||'공식 출처')+'</b><div class="url-line">'+link(s.url,s.url)+' <button class="text-button" data-copy="'+h(s.url)+'">복사</button></div>'+
(page?'<div>PDF '+h(page)+'쪽 · '+link(s.url.split('#')[0]+'#page='+page,'해당 페이지')+'</div>':'')+
'<div class="verify">최종 확인 '+h(stamp(at||data.checks[id]?.at))+'</div></div>'}
function fact(f){return '<article class="fact-card"><div class="fact-heading"><b>'+h(f.title||f.category)+'</b>'+badge(f.status)+'</div>'+
'<p class="fact-core">'+h(safeKo(f)||'한국어 번역 검토 대기')+'</p><div class="verify">'+h(f.session||'학년도 미확인')+' · 확인 '+h(stamp(f.verifiedAt))+'</div>'+
'<details><summary>프랑스어 원문</summary><p lang="fr">'+h(f.fr||'원문 미등록')+'</p></details><details><summary>한국어 번역</summary><p>'+h(safeKo(f)||'번역 대기')+'</p></details>'+
'<details open><summary>공식 출처</summary>'+(f.evidence||[]).map(e=>sourceBlock(e.sourceId,e.page,e.checkedAt)).join('')+'</details>'+
'<details><summary>변경 이력 '+(f.history||[]).length+'건</summary>'+((f.history||[]).map(v=>'<div class="evidence"><div class="verify">'+h(stamp(v.at))+'</div><p>이전 · '+h(safeHistory(v.before?.ko)||'최초 등록')+'</p><p>이후 · '+h(safeHistory(v.after?.ko))+'</p></div>').join('')||'<p>기록 없음</p>')+'</details></article>'}
function draft(c){return '<article class="fact-card"><div class="fact-heading"><b>'+h(name(school(c.schoolId)))+' · '+h(c.category)+'</b>'+badge(c.status||'review')+'</div>'+
'<p class="fact-core">'+h(safeKo(c)||'한국어 번역 대기')+'</p><div class="verify">'+h(c.session||'학년도 미확인')+' · '+h(c.change)+' · '+h(stamp(c.at))+' · '+h(c.method||'crawler')+'</div>'+
(c.translationWarning?'<p class="verify">'+h(c.translationWarning)+'</p>':'')+
'<details><summary>프랑스어 원문</summary><p lang="fr">'+h(c.quote)+'</p></details>'+
'<details><summary>한국어 번역</summary><p>'+h(safeKo(c)||'번역 검토 대기')+'</p></details>'+sourceBlock(c.sourceId,c.page,c.checkedAt||c.at)+(c.directPage?'<p>'+link(c.directPage,'Parcoursup 과정 페이지')+'</p>':c.resolvedUrl?'<p>'+link(c.resolvedUrl,'최종 확인 페이지')+'</p>':'')+(c.before?'<details><summary>이전 원문</summary><p lang="fr">'+h(c.before)+'</p></details>':'')+'</article>'}
function dashboard(){let r=data.lastRun;
return '<div class="page"><div class="hero"><div><div class="eyebrow">SESSION 2027 · FRANCE</div><h1>입시 현황 한눈에 보기</h1><p>프랑스 공립 미술학교의 공식 입시정보를 모아 봅니다.</p></div><span class="period-pill">PUBLIC SOURCES</span></div>'+
'<div class="stat-grid">'+[[data.schools.length,'등록 학교'],[data.facts.filter(f=>f.status==='confirmed').length,'확인 완료'],[data.sources.length,'등록 출처'],[data.candidates.length,'검토 후보']].map(([v,l],i)=>'<div class="stat-card '+(!i?'accent':'')+'"><div class="label">'+h(l)+'</div><div class="value">'+v+'</div></div>').join('')+'</div>'+
'<div class="content-grid"><section class="panel"><div class="panel-head"><div class="panel-title">최근 수집 및 변경</div><a href="#updates" class="text-button">전체 보기 ↗</a></div><div class="update-list">'+
data.candidates.slice(-5).reverse().map(c=>'<div class="update-row"><div class="update-date">'+h(stamp(c.at).split(' ')[0])+'</div><div><div class="update-title">'+h(name(school(c.schoolId)))+' · '+h(c.category)+'</div><div class="update-desc">'+h(safeKo(c)||'번역 검토 대기')+'</div></div>'+badge('review')+'</div>').join('')+
'</div></section><section class="panel"><div class="panel-head"><div class="panel-title">수집 상태</div></div><div class="side-panel"><p>마지막 실행 '+h(stamp(r?.at))+'</p>'+
(r?'<p>확인 '+r.checked+' · 성공 '+r.ok+' · 접근 실패 '+r.failed+'</p><p>신규 '+r.new+' · 변경 '+r.changed+' · 삭제 '+r.removed+'</p>':'<p>첫 자동 실행 전입니다.</p>')+
'<p>정기 실행은 GitHub Actions에서 하루 한 번 예약됩니다.</p></div></section></div>'+
'<div class="source-note">자동 번역과 신규 수집 내용은 검토 초안입니다. 지원 조건과 날짜는 공식 출처에서 확인하세요.</div>'+
'<div class="section-head"><div><div class="eyebrow">SCHOOL DATABASE</div><h1>학교별 진행 상황</h1></div><a href="#schools" class="text-button">전체 보기 ↗</a></div><div class="school-list">'+data.schools.slice(0,3).map(card).join('')+'</div></div>'}
function schools(){return page('SCHOOL DATABASE','학교 데이터베이스','한국어·프랑스어 학교명, 약칭, 도시로 검색합니다.',
'<input class="searchbar" id="search" placeholder="학교명 또는 도시 검색" value="'+h(query)+'"><div class="school-list" id="results"></div>')}
function results(){let list=data.schools.filter(s=>[s.koreanName,s.officialName,s.acronym,s.city,s.cityKo,s.qualifier].some(v=>norm(v).includes(norm(query))));
document.querySelector('#results').innerHTML=list.map(card).join('')||'<div class="empty">검색 결과가 없습니다.</div>'}
function detail(id){let s=school(id);if(!s)return schools();
return '<div class="page"><div class="detail-head"><div><a class="back-button" href="#schools">← 학교 목록</a><h1>'+h(name(s))+'</h1><div class="school-french detail-name-sub">'+h(sub(s))+'</div><div class="detail-sub">'+h(s.city)+'</div></div></div>'+
'<div class="detail-grid"><section class="panel"><div class="panel-head"><div class="panel-title">개별 입시정보</div></div>'+groupedAdmissions(id)+'</section>'+
'<aside class="panel side-panel"><div class="eyebrow">SCHOOL PROFILE</div><h3>학교 정보</h3><p>'+h(s.officialName)+' · '+h(s.acronym)+'</p>'+
(s.homepage?link(s.homepage,'공식 홈페이지'):'')+'<h3>등록 출처</h3>'+
data.sources.filter(x=>x.schoolId===id).map(x=>'<div class="evidence">'+link(x.url,x.title||x.url)+'<div class="verify">'+h(data.checks[x.id]?.state||'조사 대기')+' · '+h(stamp(data.checks[x.id]?.at))+'</div></div>').join('')+'</aside></div></div>'}
function compareView(){let chosen=data.schools.filter(s=>compare.has(s.id));return page('COMPARISON','학교별 비교','학교를 선택해 항목별로 비교합니다.',
'<div class="toolbar"><select id="pick"><option value="">학교 선택</option>'+data.schools.map(s=>'<option value="'+h(s.id)+'">'+h(name(s))+'</option>').join('')+'</select><button class="outline-button" id="add-compare">비교 추가</button></div>'+
'<div class="school-list">'+chosen.map(s=>'<section class="panel side-panel"><h3>'+h(name(s))+'</h3><p>'+h(sub(s))+'</p><button class="text-button" data-remove="'+h(s.id)+'">제거</button>'+
['지원 자격','프랑스어','지원 마감','실기 시험','필기 시험','면접','포트폴리오','제출 서류'].map(cat=>'<div class="evidence"><b>'+cat+'</b>'+data.facts.filter(f=>f.schoolId===s.id&&f.category===cat).map(f=>'<p>'+h(safeKo(f)||'번역 검토 대기')+' '+badge(f.status)+'</p>').join('')+'</div>').join('')+'</section>').join('')+'</div>')}
function calendar(){let list=data.facts.filter(f=>f.date&&f.session===2027).sort((a,b)=>a.date.localeCompare(b.date));
return page('KEY DATES','전형 일정표','2027학년도에 기록된 일정입니다.',
'<div class="calendar-list">'+list.map(f=>'<div class="calendar-row"><div class="calendar-date">'+h(f.date)+'</div><div class="calendar-school">'+h(name(school(f.schoolId)))+'</div><div class="calendar-title">'+h(safeKo(f)||'번역 검토 대기')+'</div>'+badge(f.status)+'</div>').join('')+'</div>')}
function updates(){let rows=data.candidates.slice().reverse();return page('CHANGE LOG','신규 정보와 변경 기록','수집 결과는 확인 전까지 검토 후보로 표시합니다.',
'<section class="panel">'+rows.slice(0,updateLimit).map(draft).join('')+(rows.length>updateLimit?'<button class="outline-button" id="more-updates">더 보기</button>':'')+'</section>'+
'<section class="panel"><div class="panel-head"><b>기존 변경 이력</b></div>'+data.facts.flatMap(f=>(f.history||[]).map(v=>'<div class="evidence"><b>'+h(name(school(f.schoolId)))+' · '+h(f.category)+'</b><div class="verify">'+h(stamp(v.at))+'</div><p>'+h(safeHistory(v.before?.ko)||'최초 등록')+' → '+h(safeHistory(v.after?.ko))+'</p></div>')).join('')+'</section>')}
function admin(){let repo=config.repository||'',base=repo?'https://github.com/'+repo:'';
let blocked=data.sources.filter(s=>data.checks[s.id]?.state==='inaccessible'||data.checks[s.id]?.state==='error');
return page('ADMINISTRATION','관리자 안내','관리 작업은 GitHub에서 인증 후 수행합니다.',
'<section class="panel side-panel"><h3>수집 및 수동 확인</h3><p>Actions에서 Collect and publish를 실행하면 전체 수집을 요청할 수 있습니다. 수동 자료는 저장소의 manual.json과 manual-files에 검토 후 등록하세요.</p>'+
(base?link(base+'/actions','GitHub Actions 열기')+' · '+link(base+'/edit/main/manual.json','수동 자료 편집'):'<p>배포 후 GitHub 저장소 링크가 표시됩니다.</p>')+
'<p>공개 저장소에 개인정보, 비밀번호, 비공개 지원자 자료를 올리지 마세요. GitHub의 저장소 권한으로 변경 권한을 관리합니다.</p></section>'+
(data.lastRun?.apiError?'<div class="source-note">공식 API 오류 · '+h(data.lastRun.apiError)+'</div>':'')+
'<section class="panel"><div class="panel-head"><b>수동 확인 필요 출처 · '+blocked.length+'건</b></div>'+blocked.map(s=>'<div class="evidence"><b>'+h(name(school(s.schoolId)))+'</b><div>'+link(s.url,s.url)+'</div><p>'+h(data.checks[s.id].reason)+'</p><div class="verify">'+h(stamp(data.checks[s.id].at))+'</div></div>').join('')+'</section>')}
function render(){let r=route(),parts=r.split('/'),view=parts[0];document.querySelectorAll('[data-nav]').forEach(a=>a.classList.toggle('active',a.dataset.nav===(view==='school'?'schools':view)));
document.querySelector('#crumb').textContent=view.toUpperCase();
app.innerHTML=view==='schools'?schools():view==='school'?detail(parts[1]):view==='compare'?compareView():view==='calendar'?calendar():view==='updates'?updates():view==='admin'?admin():dashboard();
if(view==='schools'){results();document.querySelector('#search').oninput=e=>{query=e.target.value;results()}}
let pick=document.querySelector('#add-compare');if(pick)pick.onclick=()=>{let id=document.querySelector('#pick').value;if(id){compare.add(id);render()}};
}
document.addEventListener('click',e=>{let b=e.target.closest('button');if(!b)return;
if(b.dataset.copy)navigator.clipboard?.writeText(b.dataset.copy).then(()=>{b.textContent='복사 완료'}).catch(()=>{b.textContent='주소를 직접 복사하세요'});
if(b.dataset.remove){compare.delete(b.dataset.remove);render()}
if(b.dataset.moreSchool){schoolLimit+=20;render()}
if(b.id==='more-updates'){updateLimit+=30;render()}});
const modeSelect=document.querySelector('#name-mode');modeSelect.value=mode;modeSelect.onchange=()=>{mode=modeSelect.value;try{localStorage.setItem('atelier-name-mode',mode)}catch{}render()};
async function load(){try{let [a,b]=await Promise.all([fetch('./data/state.json',{cache:'no-cache'}),fetch('./data/config.json',{cache:'no-cache'})]);if(!a.ok||!b.ok)throw Error();data=await a.json();config=await b.json();sources=new Map(data.sources.map(s=>[s.id,s]));document.querySelector('#coverage-count').textContent=data.schools.length+'개 학교 등록';render()}catch{app.innerHTML='<div class="empty">입시정보를 불러오지 못했습니다. 새로고침해 주세요.</div>'}}
window.addEventListener('hashchange',()=>{if(data){schoolLimit=20;render();window.scrollTo(0,0)}});load();
