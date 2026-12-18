/* Applicant-facing views. Original records and administrative workflows remain unchanged. */
const topics=[
 ['language','언어 조건','어학 조건'],['eligibility','지원 자격','지원 자격'],['application','원서 접수 및 지원비','지원 일정'],
 ['portfolio','포트폴리오','포트폴리오'],['practical','실기시험','실기 시험'],['written','필기시험','필기 시험'],
 ['documents','제출 서류 및 기타 과제','제출 서류'],['interview','면접','면접'],['results','합격 발표 및 등록','합격 발표']
];
const topicName=id=>topics.find(t=>t[0]===id)?.[1]||'언어 조건';
const storeKey='atelier-experience-v1';
let prefs={favorites:[],calendarMode:'favorites',calendarSchools:[],calendarTypes:null,calendarView:'month',calendarStatus:'all',topicScope:'all',topicStatus:'all',topicSort:'date',compareScope:'all',compareCols:['language','application','portfolio','exams','documents','interview','dates','eligibility','results']};
try{let saved=JSON.parse(localStorage.getItem(storeKey)||'{}');prefs={...prefs,...saved}}catch{}
for(const k of ['favorites','calendarSchools','compareCols'])if(!Array.isArray(prefs[k]))prefs[k]=[];
const savePrefs=()=>{try{localStorage.setItem(storeKey,JSON.stringify(prefs))}catch{}};
const isFav=id=>prefs.favorites.includes(id);
function toggleFav(id){prefs.favorites=isFav(id)?prefs.favorites.filter(x=>x!==id):[...prefs.favorites,id];savePrefs()}
const favButton=id=>'<button class="fav-button '+(isFav(id)?'selected':'')+'" data-fav="'+h(id)+'" aria-pressed="'+isFav(id)+'" aria-label="'+h((isFav(id)?'관심 학교 해제 · ':'관심 학교 등록 · ')+name(school(id)))+'">'+(isFav(id)?'★':'☆')+'</button>';
function topicIds(r){
 let cat=String(r.category||''),fr=String(r.fr||r.quote||''),ko=String(r.ko||''),t=fr+' '+ko,ids=[];
 if(/어학|프랑스어|언어/.test(cat))ids.push('language');
 else if(/학력 조건|지원 자격|외국인 지원/.test(cat))ids.push('eligibility');
 else if(/포트폴리오/.test(cat))ids.push('portfolio');
 else if(/실기/.test(cat))ids.push('practical');
 else if(/필기/.test(cat))ids.push('written');
 else if(/면접|구술/.test(cat))ids.push('interview');
 else if(/등록금|지원 비용|지원비|전형료/.test(cat))ids.push('application');
 else if(/제출 서류|서류 제출|서류 마감/.test(cat))ids.push('documents');
 else if(/합격 발표|결과 발표|등록 마감|등록 일정/.test(cat))ids.push('results');
 else if(/지원 시작|지원 마감|지원 일정|지원 방법|Parcoursup 마감|전형 일정/.test(cat)){
  if(/면접|entretien|oral/i.test(t))ids.push('interview');
  if(/실기|épreuve plastique|épreuves plastiques|production plastique/i.test(t))ids.push('practical');
  if(/필기|écrit/i.test(t))ids.push('written');
  if(!ids.length&&/지원 기간|지원 시작|지원 마감|지원 희망|지원서|지원합니다|원서|parcoursup|vœux|voeux|inscription/i.test(t)&&!/입학시험|입학 시험|concours d.entrée/i.test(t))ids.push('application');
 }
 return ids;
}
function usable(r){return admissionYear(r)===2027&&!['historical','unpublished','inaccessible','not_found'].includes(r.status)&&r.change!=='removed'&&!r.estimated&&!r.inferred&&
 ['confirmed','checked'].includes(r.status)&&(!r.quality||(!r.quality.blocked&&r.quality.sourceCheck?.state==='matched'))&&!!r.fr&&!!safeKo(r)&&evidenceFor(r).some(e=>src(e.sourceId))}
let indexedData=null,verifiedCache=[],pendingCache=[];
function indexRecords(){
 if(indexedData===data)return;
 indexedData=data;verifiedCache=data.facts.filter(usable);
 pendingCache=[...data.facts,...data.candidates.map(c=>({...c,fr:c.quote,status:'review'}))].filter(r=>admissionYear(r)===2027&&!usable(r)&&!['historical','unpublished','inaccessible','not_found'].includes(r.status)&&r.change!=='removed'&&!r.supersededBy&&!!safeKo(r)&&!!r.fr&&evidenceFor(r).some(e=>src(e.sourceId)));
}
function reviewedRows(){indexRecords();return verifiedCache}
function pendingRows(){indexRecords();return pendingCache}
function rowsFor(id,topic,includeReview=false){
 let rows=(includeReview?[...reviewedRows(),...pendingRows()]:reviewedRows()).filter(r=>r.schoolId===id&&topicIds(r).includes(topic));
 let seen=new Set();return rows.filter(r=>{let k=norm(r.fr)+'|'+(r.scope||'');if(seen.has(k))return false;seen.add(k);return true});
}
function availability(id,topic){
 let explicit=data.facts.filter(r=>r.schoolId===id&&admissionYear(r)===2027&&topicIds(r).includes(topic));
 if(explicit.some(r=>r.status==='unpublished'))return 'unpublished';
 if(explicit.some(r=>r.status==='inaccessible'))return 'inaccessible';
 if(pendingRows().some(r=>r.schoolId===id&&topicIds(r).includes(topic)))return 'review';
 let ss=data.sources.filter(s=>s.schoolId===id&&s.kind==='admissions');
 if(ss.length&&ss.every(s=>data.checks[s.id]?.state==='inaccessible'))return 'inaccessible';
 return 'not_found';
}
const availabilityText={unpublished:'공식 미공개 확인',inaccessible:'출처 접근 불가',review:'검토 중',not_found:'확인 자료 없음'};
const missing=(id,topic)=>'<span class="missing-info">'+h(availabilityText[availability(id,topic)])+'</span>';
// Extract only sentences already present in the stored Korean text.
const topicFields={
 language:[['요구 수준',/A1|A2|B1|B2|C1|C2/],['필수·권장',/필수|권장|요구|강력|증빙/],['인정 자격증',/DELF|DALF|TCF|TEF/i],['제출 기한',/기한|마감|까지|전에/]],
 eligibility:[['학력·지원 대상',/학력|바칼로레아|자격|지원자|외국|동등/]],
 application:[['접수 기간',/기간|시작|마감|까지|제출/],['접수처',/Parcoursup|Taïga|Taiga|사이트|플랫폼/i],['비용·결제',/유로|지원비|결제|지불|€|비용/]],
 portfolio:[['제출 일정',/기간|마감|까지|전에|제출일/],['작품·페이지',/작품|페이지|쪽|점/],['형식·용량',/PDF|JPEG|MB|Mo|용량|형식/i],['제출 방법',/이메일|사이트|플랫폼|제출/]],
 practical:[['문제·주제',/문제|주제|과제/],['일정·기한',/날짜|일|월|기한|마감/],['제작·제출 조건',/재료|형식|사진|영상|설명|용량|제출|PDF/i]],
 written:[['시험 내용·방식',/문제|주제|방식|필기|분|시간|분량/],['제출 일정',/일|월|기한|마감|제출/]],
 documents:[['제출물',/서류|영상|동기|무드보드|과제|포트폴리오/],['제출 조건',/기한|마감|제출|형식|용량|이메일/]],
 interview:[['일정',/일|월|시간|기한/],['진행 방식·준비',/대면|비대면|온라인|화상|원격|현장|준비|요청/]],
 results:[['발표·등록',/발표|합격|등록|마감|기간/]]
};
function structuredFields(r,topic){
 let sentences=(safeKo(r)||'').split(/(?<=[.!?])\s+|\n+/).filter(Boolean),items=[];
 for(let [label,pattern] of topicFields[topic]||[]){
  let matches=sentences.filter(s=>pattern.test(s));if(matches.length)items.push('<div><b>'+h(label)+'</b><span>'+h(matches.join(' '))+'</span></div>');
 }
 return items.length?'<details class="record-details"><summary>세부 조건별 보기</summary><div class="structured-fields">'+items.join('')+'</div></details>':'';
}
function signals(r,topic){
 let text=(r.fr||'')+' '+(safeKo(r)||''), patterns=[
  [/\b(?:A1|A2|B1|B2|C1|C2)\b/gi,'언어 수준'],
  [/\b(?:DELF|DALF|TCF|TEF)\b/gi,'자격증'],
  [/\b(?:Parcoursup|Taïga|Taiga|Campus Art)\b/gi,'접수·제출'],
  [/\b(?:PDF|JPEG|JPG|MP4|PNG)\b/gi,'파일 형식'],
  [/\b\d+(?:[,.]\d+)?\s*(?:Mo|MB|Go|GB|pages?|€|euros?)\b/gi,'규격·비용'],
  [/\b(?:obligatoire|recommandé(?:e)?|fortement conseillé(?:e)?|requis(?:e)?)\b/gi,'원문 조건']
 ];
 if(topic==='language'||topic==='portfolio'||topic==='application'||topic==='practical'||topic==='documents'||topic==='written'||topic==='interview'){
  let found=[];for(let [re,label] of patterns){let m=[...new Set((text.match(re)||[]).map(x=>x.trim()))].slice(0,4);if(m.length)found.push('<span><b>'+h(label)+'</b> '+h(m.join(' · '))+'</span>')}
  return found.length?'<div class="signal-list">'+found.join('')+'</div>':'';
 }return '';
}
function evidenceDetails(r){
 return '<details class="record-details"><summary>원문·출처·검토 정보</summary>'+
 (r.sourceContext?'<p lang="fr">'+h(r.sourceContext)+'</p>':'')+'<p lang="fr">'+h(r.fr||'원문 없음')+'</p><p>'+h(safeKo(r)||'번역 검토 대기')+'</p>'+
 '<p class="record-meta">'+h(r.session||'학년도 미확인')+' · '+h(r.scope==='first_year'?'1학년':r.scope||'전형 미확인')+' · 확인 '+h(stamp(r.verifiedAt||r.checkedAt||r.at))+'</p>'+
 evidenceFor(r).map(e=>sourceBlock(e.sourceId,e.page,e.checkedAt||r.verifiedAt)).join('')+
 (r.history||[]).map(v=>'<p>'+h(stamp(v.at))+' · '+h(safeHistory(v.before?.ko))+' → '+h(safeHistory(v.after?.ko))+'</p>').join('')+'</details>';
}
function recordView(r,topic,compact=false){
 let source=evidenceFor(r).map(e=>src(e.sourceId)).find(Boolean);
 return '<div class="record-view"><p class="record-core">'+h(safeKo(r)||'번역 검토 대기')+'</p>'+
 (r.status==='review'?'<span class="missing-info">검토 필요</span>':'')+
 (!compact?signals(r,topic)+structuredFields(r,topic):'')+
 (source?'<div><a class="subtle-link" target="_blank" rel="noopener noreferrer" href="'+h(safe(source.url))+'">공식 출처 ↗</a></div>':'')+evidenceDetails(r)+'</div>';
}
function schoolHeading(s){return '<div class="identity"><a href="#school/'+encodeURIComponent(s.id)+'">'+h(name(s))+'</a><div class="french-name">'+h(sub(s))+'</div></div>'}
function schoolSummary(s){
 let rows=[...reviewedRows().filter(r=>r.schoolId===s.id)].filter(r=>r.date||r.startDate);
 let dates=rows.filter(r=>topicIds(r).includes('application')).sort((a,b)=>(a.date||'').localeCompare(b.date||''));
 let application=dates[0];
 let items=[['원서 접수','application'],['언어 조건','language'],['포트폴리오','portfolio'],['실기·필기','practical'],['면접','interview']];
 return items.map(([label,id])=>{
  let rs=rowsFor(s.id,id);if(id==='practical')rs=[...rs,...rowsFor(s.id,'written')];
  let text=rs[0]?safeKo(rs[0]):null;
  if(id==='application'&&application)text=safeKo(application);
  return '<div class="summary-line"><span>'+label+'</span><b>'+ (text?h(text):missing(s.id,id))+'</b></div>';
 }).join('');
}
function compactSchool(s,expanded=false){
 return '<article class="app-school"><div class="app-school-head">'+schoolHeading(s)+favButton(s.id)+'</div>'+
 (expanded?'<div class="school-summary-lines">'+schoolSummary(s)+'</div>':'<div class="record-meta">'+h(s.cityKo||s.city)+' · '+h(schoolProgress(s.id))+'</div>')+
 '<a class="subtle-link" href="#school/'+encodeURIComponent(s.id)+'">학교 상세 보기 →</a></article>';
}
function topicTiles(){return '<div class="topic-tiles">'+topics.map((t,i)=>'<a href="#categories/'+t[0]+'"><span class="tile-number">'+String(i+1).padStart(2,'0')+'</span>'+h(t[1])+' <span aria-hidden="true">↗</span></a>').join('')+'</div>'}
function experienceHome(){
 return '<div class="page applicant-page"><div class="app-hero"><div class="eyebrow">ATELIER ADMISSIONS · SESSION 2027</div><h1>프랑스 보자르 입시정보</h1><p>학교별 준비 조건과 전형 일정을 공식 출처로 살펴보세요.</p></div>'+
 '<section class="app-section"><div class="section-label"><h2>입시정보 둘러보기</h2><a class="subtle-link" href="#categories">전체 카테고리 →</a></div>'+topicTiles()+'</section>'+
 '<section class="app-section"><div class="section-label"><h2>학교별 핵심 정보</h2><a class="subtle-link" href="#schools">전체 학교 →</a></div>'+
 '<div class="app-school-grid">'+data.schools.slice(0,6).map(s=>compactSchool(s,true)).join('')+'</div></section>'+
 '<section class="app-section"><div class="section-label"><h2>나의 관심 학교</h2><a class="subtle-link" href="#favorites">모아 보기 →</a></div>'+
 (prefs.favorites.length?'<div class="app-school-grid">'+data.schools.filter(s=>isFav(s.id)).map(s=>compactSchool(s)).join('')+'</div>':'<p class="muted-copy">학교의 ☆ 버튼을 눌러 관심 학교를 저장하세요.</p>')+'</section></div>';
}
let appSearch='',favoriteSearch='',topicSearch='',schoolShowMap=false,schoolViewLimit=20,compareSearch='';
function matchesSchool(s,q){return [s.koreanName,s.officialName,s.acronym,s.city,s.cityKo,s.qualifier].some(v=>norm(v).includes(norm(q)))}
function schoolDirectory(favoritesOnly=false){
 let search=favoritesOnly?favoriteSearch:appSearch;
 let list=data.schools.filter(s=>(!favoritesOnly||isFav(s.id))&&matchesSchool(s,search));
 return '<div class="page applicant-page"><div class="app-hero"><div class="eyebrow">'+(favoritesOnly?'MY SCHOOLS':'SCHOOL DIRECTORY')+'</div><h1>'+(favoritesOnly?'관심 학교':'학교별 입시정보')+'</h1><p>'+(favoritesOnly?'이 브라우저에 저장한 학교입니다.':'학교명 또는 도시를 검색하고 공식 입시정보를 확인하세요.')+'</p></div>'+
 '<div class="app-toolbar"><input id="directory-search" type="search" placeholder="학교명·도시·약칭 검색" value="'+h(search)+'" aria-label="학교 검색">'+
 (!favoritesOnly?'<button class="plain-control" data-map-toggle aria-expanded="'+schoolShowMap+'">'+(schoolShowMap?'지도 닫기':'프랑스 지도 보기')+'</button>':'<a class="plain-control" href="#schools">학교 찾기</a>')+'</div>'+
 (!favoritesOnly&&schoolShowMap?mapPanel():'')+
 '<div id="directory-results">'+directoryResults(list)+'</div></div>';
}
function directoryResults(list){
 return '<div class="result-count">'+list.length+'개 학교</div><div class="app-school-grid">'+list.slice(0,schoolViewLimit).map(s=>compactSchool(s,true)).join('')+'</div>'+
 (!list.length?'<p class="muted-copy">표시할 학교가 없습니다.</p>':'')+
 (list.length>schoolViewLimit?'<button class="plain-control" data-directory-more>더 보기</button>':'');
}
function topicPage(id){
 let topic=topics.some(t=>t[0]===id)?id:'language';
 let list=data.schools.filter(s=>(prefs.topicScope!=='favorites'||isFav(s.id))&&matchesSchool(s,topicSearch));
 let include=prefs.topicStatus==='review',rows=s=>rowsFor(s.id,topic,include);
 if(prefs.topicStatus==='available')list=list.filter(s=>rows(s).length);
 if(prefs.topicStatus==='unavailable')list=list.filter(s=>!rows(s).length);
 if(['unpublished','inaccessible','not_found'].includes(prefs.topicStatus))list=list.filter(s=>!rows(s).length&&availability(s.id,topic)===prefs.topicStatus);
 if(prefs.topicSort==='date')list.sort((a,b)=>(rows(a).map(r=>r.date||r.startDate||'9999').sort()[0]||'9999').localeCompare(rows(b).map(r=>r.date||r.startDate||'9999').sort()[0]||'9999')||name(a).localeCompare(name(b),'ko'));
 else list.sort((a,b)=>name(a).localeCompare(name(b),'ko'));
 return '<div class="page applicant-page"><div class="app-hero"><div class="eyebrow">ADMISSIONS BY TOPIC</div><h1>카테고리별 입시정보</h1></div>'+
 '<div class="app-toolbar"><label>카테고리 <select id="topic-select">'+topics.map(t=>'<option value="'+t[0]+'" '+(t[0]===topic?'selected':'')+'>'+h(t[1])+'</option>').join('')+'</select></label></div>'+
 '<section class="app-section"><div class="section-label"><h2>'+h(topicName(topic))+' 학교별 비교</h2></div>'+
 '<div class="app-toolbar"><input id="topic-search" type="search" placeholder="학교명 검색" value="'+h(topicSearch)+'" aria-label="학교 검색">'+
 prefSelect('topicScope',[['all','전체 학교'],['favorites','관심 학교']])+prefSelect('topicStatus',[['all','전체 상태'],['available','확인 자료 있음'],['unavailable','확인 자료 없음'],['unpublished','공식 미공개 확인'],['inaccessible','출처 접근 불가'],['not_found','확인 자료 없음만'],['review','검토 자료 포함']])+
 prefSelect('topicSort',[['date','날짜순'],['name','학교명순']])+'</div>'+
 '<div class="topic-results">'+list.map(s=>{let rs=rows(s);return '<article class="topic-school"><div class="app-school-head">'+schoolHeading(s)+favButton(s.id)+'</div>'+
 (rs.length?rs.map(r=>recordView(r,topic)).join(''):missing(s.id,topic))+
 '<a class="subtle-link" href="#school/'+encodeURIComponent(s.id)+'">학교 상세 →</a></article>'}).join('')+'</div>'+
 (!list.length?'<p class="muted-copy">조건에 맞는 학교가 없습니다.</p>':'')+'</section></div>';
}
function prefSelect(key,options){return '<select data-pref="'+key+'" aria-label="'+h(key)+'">'+options.map(([v,l])=>'<option value="'+h(v)+'" '+(prefs[key]===v?'selected':'')+'>'+h(l)+'</option>').join('')+'</select>'}
const compareColumns=[
 ['language','언어 조건',['language']],['application','원서 접수·지원비',['application']],['portfolio','포트폴리오',['portfolio']],
 ['exams','실기·필기시험',['practical','written']],['documents','기타 제출물',['documents']],['interview','면접',['interview']],
 ['dates','주요 마감일',['dates']],['eligibility','지원 자격',['eligibility']],['results','합격·등록',['results']]
];
function dateRows(id){return reviewedRows().filter(r=>r.schoolId===id&&(r.date||r.endDate)).sort((a,b)=>(a.endDate||a.date).localeCompare(b.endDate||b.date))}
function compareCell(id,col){
 let rows=col==='dates'?dateRows(id).filter(r=>r.endDate||/마감|제출|발표|등록/.test(r.category)):compareColumns.find(c=>c[0]===col)[2].flatMap(t=>rowsFor(id,t));
 if(!rows.length)return '<span class="missing-info">'+h(availabilityText[col==='dates'?'not_found':availability(id,col==='exams'?'practical':col)]||'확인 자료 없음')+'</span>';
 return rows.map((r,i)=>i===0?recordView(r,col,true):'<details class="record-details"><summary>추가 정보 '+i+'</summary>'+recordView(r,col,true)+'</details>').join('');
}
function comparisonPage(){
 let cols=compareColumns.filter(c=>prefs.compareCols.includes(c[0]));
 let list=data.schools.filter(s=>(prefs.compareScope!=='favorites'||isFav(s.id))&&matchesSchool(s,compareSearch));
 let fields='<details class="control-details"><summary>표시할 열 선택</summary><div class="check-grid">'+compareColumns.map(([id,label])=>'<label><input type="checkbox" data-column="'+id+'" '+(prefs.compareCols.includes(id)?'checked':'')+'> '+h(label)+'</label>').join('')+'</div></details>';
 let table='<div class="comparison-scroll"><table class="comparison-table"><thead><tr><th scope="col">학교명</th>'+cols.map(c=>'<th scope="col">'+h(c[1])+'</th>').join('')+'</tr></thead><tbody>'+
 list.map(s=>'<tr><th scope="row">'+schoolHeading(s)+favButton(s.id)+'</th>'+cols.map(c=>'<td>'+compareCell(s.id,c[0])+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 let cards='<div class="comparison-cards">'+list.map(s=>'<article class="topic-school"><div class="app-school-head">'+schoolHeading(s)+favButton(s.id)+'</div>'+
 cols.map(c=>'<section class="compare-card-section"><h3>'+h(c[1])+'</h3>'+compareCell(s.id,c[0])+'</section>').join('')+'</article>').join('')+'</div>';
 return '<div class="page applicant-page"><div class="app-hero"><div class="eyebrow">SCHOOL COMPARISON</div><h1>학교 비교</h1><p>학교별 확인 자료를 항목별로 비교합니다.</p></div>'+
 '<div class="app-toolbar"><input id="compare-search" type="search" placeholder="학교명 검색" value="'+h(compareSearch)+'" aria-label="학교 검색">'+prefSelect('compareScope',[['all','전체 학교'],['favorites','관심 학교']])+fields+'</div>'+
 '<div class="result-count">'+list.length+'개 학교 · 표는 좌우로 이동할 수 있습니다.</div>'+
 (list.length?table+cards:'<p class="muted-copy">표시할 학교가 없습니다. 학교에 별표를 추가해 보세요.</p>')+'</div>';
}
function schoolDetailPage(id){
 let s=school(id);if(!s)return schoolDirectory();
 let sections=topics.map(([key,label])=>{
  let rs=rowsFor(id,key);
  return '<section class="detail-topic"><div class="section-label"><h2>'+h(label)+'</h2><a class="subtle-link" href="#categories/'+key+'">학교별 비교 →</a></div>'+
  (rs.length?rs.map(r=>recordView(r,key)).join(''):missing(id,key))+'</section>';
 }).join('');
 let other=reviewedRows().filter(r=>r.schoolId===id&&!topicIds(r).length);
 return '<div class="page applicant-page"><a class="subtle-link back-link" href="#schools">← 학교별 입시정보</a>'+
 '<div class="app-hero"><div class="app-school-head"><div><div class="eyebrow">SCHOOL PROFILE · SESSION 2027</div><h1>'+h(name(s))+'</h1><p>'+h(sub(s))+' · '+h(s.cityKo||s.city)+'</p></div>'+favButton(id)+'</div></div>'+
 sourceLinks(s)+'<div class="detail-topics">'+sections+(other.length?'<section class="detail-topic"><div class="section-label"><h2>기타 전형 정보</h2></div>'+other.map(r=>recordView(r,'other')).join('')+'</section>':'')+'</div>'+
 '<details class="control-details"><summary>과거 자료 및 전체 검토 기록</summary>'+groupedAdmissions(id)+'</details></div>';
}
const calTypeNames=[['application','지원 시작·마감'],['portfolio','포트폴리오 제출'],['prompt','실기 문제 공개'],['practical','실기시험'],['written','필기시험'],['documents','서류·기타 과제'],['interview','면접'],['results','합격·등록'],['other','기타']];
let calMonth=null,calendarPickerOpen=false,calendarSchoolSearch='';
function frenchTime(r){
 let t=String(r.time||'')+' '+String(r.fr||'');
 let m=t.match(/\b([01]?\d|2[0-3])\s*h\s*([0-5]\d)\b/i)||t.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
 return m?String(+m[1]).padStart(2,'0')+':'+m[2]:null;
}
function koreanTime(date,time,sid){
 let s=school(sid);if(!time||!s||/réunion|reunion|martinique|guadeloupe|guyane|mayotte|nouvelle.calédonie|polynésie/i.test([s.city,s.officialName,s.id].join(' ')))return null;
 let target=date+'T'+time+':00',guess=new Date(target+'Z');
 if(Number.isNaN(guess.getTime()))return null;
 const fmt=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 for(let i=0;i<2;i++){
  let parts=Object.fromEntries(fmt.formatToParts(guess).map(p=>[p.type,p.value]));
  let parisAsUTC=Date.parse(parts.year+'-'+parts.month+'-'+parts.day+'T'+parts.hour+':'+parts.minute+':'+parts.second+'Z');
  guess=new Date(guess.getTime()+(Date.parse(target+'Z')-parisAsUTC));
 }
 return new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(guess);
}
function eventType(r){
 let ids=topicIds(r);
 if(ids.includes('application'))return 'application';
 if(ids.includes('portfolio'))return 'portfolio';
 if(ids.includes('practical'))return /문제 공개|공개일|publication du sujet|mise en ligne du sujet/i.test((r.fr||'')+' '+(r.ko||''))?'prompt':'practical';
 if(ids.includes('written'))return 'written';
 if(ids.includes('interview'))return 'interview';
 if(ids.includes('results'))return 'results';
 if(ids.includes('documents'))return 'documents';
 return 'other';
}
function personalEvents(){
 let map=new Map();
 for(let r of reviewedRows()){
  let start=r.startDate||r.date,end=r.endDate||start;
  if(!/^\d{4}-\d\d-\d\d$/.test(start||'')||!/^\d{4}-\d\d-\d\d$/.test(end||'')||end<start)continue;
  let type=eventType(r),edges=start===end?[[start,'']]:[[start,' 시작'],[end,' 마감']];
  for(let [date,edge] of edges){
   let key=[r.schoolId,type,date,edge,r.scope||'',r.dateQualifier||''].join('|');
   if(!map.has(key))map.set(key,{key,date,edge,type,r,start,end});
  }
 }
 return [...map.values()].sort((a,b)=>a.date.localeCompare(b.date));
}
function calendarSelection(){
 return prefs.calendarMode==='all'?data.schools.map(s=>s.id):prefs.calendarMode==='favorites'?prefs.favorites:prefs.calendarSchools;
}
function calendarEventLabel(e){
 let label=calTypeNames.find(t=>t[0]===e.type)?.[1]||'기타';
 if(e.type==='application')label=e.r.category==='지원 마감'?'지원 마감':e.r.category==='지원 시작'?'지원 시작':/비용|지원비|등록금/.test(e.r.category)?'지원비':'지원';
 return label+e.edge+(e.r.dateQualifier==='alternative'?' (선택일)':'');
}
function openPersonalEvent(key){
 let e=personalEvents().find(x=>x.key===key);if(!e)return;
 let r=e.r,time=e.start!==e.end&&e.date!==e.end?null:frenchTime(r),kr=koreanTime(e.date,time,r.schoolId);
 showDialog(name(school(r.schoolId))+' · '+calendarEventLabel(e),
 '<p>프랑스 현지 날짜 · '+h(e.date)+(time?' '+h(time):' · 시간 미확인')+'</p>'+
 (kr?'<p>한국 시간 · '+h(kr)+'</p>':'')+
 (e.end!==e.start?'<p>전체 기간 · '+h(e.start)+' ~ '+h(e.end)+'</p>':'')+
 '<p>'+h(safeKo(r))+'</p>'+evidenceDetails(r)+
 '<p><a class="subtle-link" href="#school/'+h(r.schoolId)+'">학교 상세 →</a></p>');
}
function personalCalendar(){
 let selected=new Set(calendarSelection()),events=personalEvents().filter(e=>selected.has(e.r.schoolId)&&(!prefs.calendarTypes||prefs.calendarTypes.includes(e.type))&&
 (prefs.calendarStatus==='all'||(prefs.calendarStatus==='confirmed'?e.r.status==='confirmed':e.r.status==='checked')));
 if(!calMonth){
  let next=events.find(e=>e.date>=iso(new Date()));
  calMonth=next?new Date(+next.date.slice(0,4),+next.date.slice(5,7)-1,1):new Date(new Date().getFullYear(),new Date().getMonth(),1);
 }
 let picker='<details class="control-details" data-calendar-picker '+(calendarPickerOpen?'open':'')+'><summary>학교 선택 · '+selected.size+'개</summary>'+
 '<div class="app-toolbar"><input id="calendar-school-search" type="search" placeholder="학교 검색" value="'+h(calendarSchoolSearch)+'" aria-label="캘린더 학교 검색">'+
 '<button class="plain-control" data-cal-select="all">전체 선택</button><button class="plain-control" data-cal-select="none">전체 해제</button><button class="plain-control" data-cal-select="favorites">관심 학교</button></div>'+
 '<div class="check-grid school-checks">'+data.schools.filter(s=>matchesSchool(s,calendarSchoolSearch)).map(s=>'<label><input type="checkbox" data-cal-school="'+h(s.id)+'" '+(selected.has(s.id)?'checked':'')+'> '+h(name(s))+'</label>').join('')+'</div></details>';
 let typeControls='<details class="control-details"><summary>일정 종류 · '+(prefs.calendarTypes===null?'전체':prefs.calendarTypes.length)+'</summary><div class="check-grid">'+calTypeNames.map(([id,label])=>'<label><input type="checkbox" data-cal-type="'+id+'" '+(!prefs.calendarTypes||prefs.calendarTypes.includes(id)?'checked':'')+'> '+h(label)+'</label>').join('')+'</div></details>';
 let body='';
 if(!selected.size)body='<div class="empty">관심 학교를 등록하거나 학교 선택에서 표시할 학교를 고르세요.</div>';
 else if(prefs.calendarView==='list')body='<div class="personal-list">'+events.map(e=>'<button class="personal-event type-'+h(e.type)+'" data-personal-event="'+h(e.key)+'"><b>'+h(e.date)+'</b> '+h(name(school(e.r.schoolId)))+' · '+h(calendarEventLabel(e))+'</button>').join('')+'</div>';
 else{
  let y=calMonth.getFullYear(),m=calMonth.getMonth(),first=new Date(y,m,1),offset=(first.getDay()+6)%7,start=new Date(y,m,1-offset);
  body='<div class="app-toolbar month-nav"><button class="plain-control" data-personal-month="-1" aria-label="이전 달">←</button><h2>'+y+'년 '+(m+1)+'월</h2><button class="plain-control" data-personal-month="1" aria-label="다음 달">→</button><button class="plain-control" data-personal-today>오늘</button></div>'+
 '<div class="calendar-grid">'+['월','화','수','목','금','토','일'].map(x=>'<div class="cal-week">'+x+'</div>').join('');
  for(let i=0;i<42;i++){
   let d=new Date(start);d.setDate(start.getDate()+i);let key=iso(d);
   body+='<div class="cal-cell '+(d.getMonth()!==m?'outside':'')+'"><b>'+d.getDate()+'</b>'+
   events.filter(e=>e.date===key).map(e=>{
    let tm=e.start===e.end||e.date===e.end?frenchTime(e.r):null,kr=koreanTime(e.date,tm,e.r.schoolId);
    let tip=[name(school(e.r.schoolId)),calendarEventLabel(e),e.date+(tm?' '+tm:''),kr?'한국 시간 '+kr:'',
     safeKo(e.r),e.start+' ~ '+e.end,status[e.r.status]||e.r.status,
     ...evidenceFor(e.r).map(x=>src(x.sourceId)?.url).filter(Boolean)].filter(Boolean).join('\n');
    return '<button class="personal-event type-'+h(e.type)+' '+(e.edge===' 마감'?'deadline':'')+'" data-personal-event="'+h(e.key)+'" title="'+h(tip)+'">'+h(name(school(e.r.schoolId)))+'<br>'+h(calendarEventLabel(e))+'</button>';
   }).join('')+'</div>';
  }body+='</div>';
 }
 return '<div class="page applicant-page"><div class="app-hero"><div class="eyebrow">MY ADMISSIONS CALENDAR</div><h1>입시 캘린더</h1><p>2027학년도 확인 자료 · 프랑스 현지 날짜 기준</p></div>'+
 '<div class="app-toolbar">'+prefSelect('calendarMode',[['favorites','관심 학교'],['all','전체 학교'],['custom','직접 선택']])+prefSelect('calendarView',[['month','월간 보기'],['list','목록 보기']])+
 prefSelect('calendarStatus',[['all','전체 확인 상태'],['confirmed','승인 완료'],['checked','직접 확인']])+'</div>'+
 picker+typeControls+body+'</div>';
}
const previousRender=render;
render=function(){
 let parts=route().split('/'),view=parts[0];
 let views=['dashboard','schools','categories','compare','favorites','calendar','school'];
 if(!views.includes(view)){
  previousRender();
  if(view==='help')app.querySelector('.page')?.insertAdjacentHTML('afterbegin',
   '<section class="ext-panel"><h3>새 입시정보 화면 사용법</h3><p>홈에서 카테고리를 선택해 학교별 조건과 출처를 비교하세요. 학교 옆 ☆를 누르면 이 브라우저의 관심 학교에 저장됩니다. 입시 캘린더는 기본적으로 관심 학교만 표시합니다. 학교 선택에서 전체 또는 직접 선택으로 바꿀 수 있습니다.</p><p>학교 비교에서는 표시할 열을 고르고, 원문·출처에서 근거를 확인하세요. 확인 자료 없음은 미공개를 뜻하지 않습니다.</p></section>');
  return;
 }
 let nav=view==='school'?'schools':view;
 document.querySelectorAll('[data-nav]').forEach(a=>a.classList.toggle('active',a.dataset.nav===nav));
 document.querySelector('#crumb').textContent=({dashboard:'HOME',schools:'SCHOOLS',categories:'TOPICS',compare:'COMPARISON',favorites:'MY SCHOOLS',calendar:'CALENDAR',school:'SCHOOL'})[view];
 if(map){map.remove();map=null;mapLayer=null;mapTiles=null}
 app.innerHTML=view==='dashboard'?experienceHome():view==='schools'?schoolDirectory():view==='favorites'?schoolDirectory(true):
 view==='categories'?topicPage(parts[1]):view==='compare'?comparisonPage():view==='calendar'?personalCalendar():schoolDetailPage(parts[1]);
 if(view==='schools'&&schoolShowMap){query=appSearch;mountMap()}
};
function rerenderFocus(id){
 let el=document.getElementById(id),pos=el?.selectionStart;
 render();let next=document.getElementById(id);if(next){next.focus();try{next.setSelectionRange(pos,pos)}catch{}}
}
document.addEventListener('input',e=>{
 let id=e.target.id;
 if(id==='directory-search'){
  let favOnly=route().split('/')[0]==='favorites',search=e.target.value;
  if(favOnly)favoriteSearch=search;else{appSearch=search;query=search}
  schoolViewLimit=20;
  let list=data.schools.filter(s=>(!favOnly||isFav(s.id))&&matchesSchool(s,search));
  document.querySelector('#directory-results').innerHTML=directoryResults(list);if(map)drawMarkers();
 }else if(id==='topic-search'){topicSearch=e.target.value;rerenderFocus(id)}
 else if(id==='compare-search'){compareSearch=e.target.value;rerenderFocus(id)}
 else if(id==='calendar-school-search'){calendarSchoolSearch=e.target.value;calendarPickerOpen=true;rerenderFocus(id)}
});
document.addEventListener('change',e=>{
 let el=e.target,d=el.dataset;
 if(el.id==='topic-select'){location.hash='categories/'+el.value;return}
 if(d.pref){prefs[d.pref]=el.value;savePrefs();render();return}
 if(d.column){
  prefs.compareCols=el.checked?[...new Set([...prefs.compareCols,d.column])]:prefs.compareCols.filter(x=>x!==d.column);
  savePrefs();render();let box=app.querySelector('[data-column="'+d.column+'"]');if(box){box.closest('details').open=true;box.focus()}return;
 }
 if(d.calSchool){
  let set=new Set(calendarSelection());el.checked?set.add(d.calSchool):set.delete(d.calSchool);
  prefs.calendarMode='custom';prefs.calendarSchools=[...set];calendarPickerOpen=true;savePrefs();render();return;
 }
 if(d.calType){
  let set=new Set(prefs.calendarTypes||calTypeNames.map(t=>t[0]));el.checked?set.add(d.calType):set.delete(d.calType);
  prefs.calendarTypes=[...set];savePrefs();render();
  let box=app.querySelector('[data-cal-type="'+d.calType+'"]');if(box){box.closest('details').open=true;box.focus()}return;
 }
});
document.addEventListener('toggle',e=>{
 if(e.target.matches?.('[data-calendar-picker]'))calendarPickerOpen=e.target.open;
},true);
document.addEventListener('click',e=>{
 let b=e.target.closest('button');if(!b)return;let d=b.dataset;
 if(d.fav){toggleFav(d.fav);render();app.querySelector('[data-fav="'+d.fav+'"]')?.focus();return}
 if(b.hasAttribute('data-map-toggle')){schoolShowMap=!schoolShowMap;render();return}
 if(b.hasAttribute('data-directory-more')){schoolViewLimit+=20;render();return}
 if(d.calSelect){
  prefs.calendarMode=d.calSelect==='favorites'?'favorites':d.calSelect==='all'?'all':'custom';
  if(d.calSelect==='none')prefs.calendarSchools=[];
  calendarPickerOpen=true;savePrefs();render();return;
 }
 if(d.personalMonth){calMonth=new Date(calMonth.getFullYear(),calMonth.getMonth()+Number(d.personalMonth),1);render();return}
 if(b.hasAttribute('data-personal-today')){calMonth=new Date();render();return}
 if(d.personalEvent){openPersonalEvent(d.personalEvent);return}
});
document.addEventListener('click',e=>{
 let a=e.target.closest('dialog a[href^="#school/"]');if(a)a.closest('dialog')?.close();
});
