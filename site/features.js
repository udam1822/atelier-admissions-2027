/* Public views and GitHub-authenticated administration links. */
let locations={},baseMap=null,map=null,mapLayer=null,mapTiles=null,mapVisible=false,mapMode=false,selectedMonth=new Date(),calendarMode='month';
let calFilters={school:'all',type:'all',status:'all'},mapQuery='';
const mapColors={'지원 시작':'#397d68','지원 마감':'#a74542','서류 제출':'#7860a3','제출 서류':'#7860a3','포트폴리오':'#8855a0','실기 시험':'#b47b38','필기 시험':'#a15e34','면접':'#3b709b','합격 발표':'#397b46','등록 마감':'#9a4866','오픈캠퍼스':'#527b87'};
const repoUrl=()=>config.repository?'https://github.com/'+config.repository:'';
function extLink(url,label){return safe(url)!=='#'?'<a class="ext-link" href="'+h(safe(url))+'" target="_blank" rel="noopener noreferrer">'+h(label)+' ↗</a>':''}
function issueUrl(action='',sid='',reference=''){
 let base=repoUrl();if(!base)return '#admin';
 let s=school(sid),f=data.facts.find(x=>x.id===reference),c=data.candidates.find(x=>x.id===reference),sourceId=c?.sourceId||f?.evidence?.[0]?.sourceId||reference,params=new URLSearchParams({template:'review.yml',title:'[입시 검토] '+(s?.koreanName||''),action,school:s? s.id+' | '+(s.koreanName||s.officialName):sid==='national'?'national | Parcoursup':'',reference,source:src(sourceId)?.url||''});
 let item=c||f;
 if(item){
  if(item.session)params.set('year',String(item.session));
  if(item.category)params.set('category',item.category);
  if(item.date)params.set('date',item.date);
  if(item.endDate)params.set('end',item.endDate);
  if(item.time)params.set('time',item.time);
  if(['검토 완료 및 승인','기존 정보 수정','번역 수정'].includes(action)){
   params.set('french',(item.quote||item.fr||'').slice(0,1200));
   if(safeKo(item))params.set('korean',safeKo(item).slice(0,1200));
  }
 }
 return base+'/issues/new?'+params.toString();
}
function issueLink(label,action='',sid='',ref=''){return extLink(issueUrl(action,sid,ref),label)}
function workflowLink(){return extLink(repoUrl()+'/actions/workflows/publish.yml','수집 실행 화면')}
function showDialog(title,content){let d=document.createElement('dialog');d.className='ext-dialog';d.innerHTML='<h2>'+h(title)+'</h2>'+content+'<div class="ext-controls"><button class="ext-button" data-close>닫기</button></div>';document.body.append(d);d.querySelector('[data-close]').onclick=()=>d.close();d.onclose=()=>d.remove();d.showModal();return d}
function sourceLinks(s){
 const all=data.sources.filter(x=>x.schoolId===s.id),ok=x=>data.checks[x.id]?.state==='ok';
 const home=s.homepage,admit=all.filter(x=>x.kind==='admissions'&&ok(x)&&/admission|concours|candidature|inscription|entrée/i.test(x.url+' '+x.title)).slice(0,3);
 const pdf=all.filter(x=>x.kind==='pdf'&&ok(x)&&/concours|admission|règlement|notice|candidature/i.test(x.url+' '+x.title)).slice(0,3);
 const forms=all.filter(x=>ok(x)&&/formulaire|dossier.de.candidature|fiche.de.candidature/i.test(x.url+' '+x.title)).slice(0,3);
 const parcours=[...new Set([...all.filter(x=>x.kind==='parcoursup'&&(x.indexedAt||['ok','indexed'].includes(data.checks[x.id]?.state))).map(x=>x.url),...data.candidates.filter(c=>c.schoolId===s.id&&c.method==='official_api'&&c.directPage).map(c=>c.directPage)])].slice(0,6);
 const group=(label,links)=>'<div><b>'+h(label)+'</b><div class="ext-links">'+(links.join('')||'<span class="map-note">확인된 링크 없음</span>')+'</div></div>';
 return (s.admissionsNotice?'<p class="map-note">'+h(s.admissionsNotice.text)+' '+link(s.admissionsNotice.url,'공식 기록')+'</p>':'')+'<section class="ext-panel"><div class="eyebrow">OFFICIAL LINKS</div><h3>공식 링크</h3>'+
 group('학교 공식 홈페이지',home&&all.some(x=>x.url.replace(/\/$/,'')===home.replace(/\/$/,'')&&ok(x))?[extLink(home,'학교 홈페이지')]:[])+
 group('학교 입학 안내',admit.map(x=>extLink(x.url,x.title||'입학 안내')))+
 group('Parcoursup 개별 모집',parcours.map((u,i)=>extLink(u,'모집 페이지 '+(i+1))))+
 group('공식 모집요강 PDF',pdf.map(x=>extLink(x.url,x.title||'모집요강')))+
 group('지원서 및 제출 양식',forms.map(x=>extLink(x.url,x.title||'지원 양식')))+
 '<div class="ext-links">'+issueLink('학교 정보 등록','신규 정보 등록',s.id)+issueLink('확인 결과 등록','직접 확인 완료',s.id)+'</div></section>';
}
function mountMap(){
 const el=document.querySelector('#school-map');if(!el||!window.L)return;
 map=L.map(el,{scrollWheelZoom:false}).setView([46.6,2.5],5);
 L.control.attribution({prefix:false}).addTo(map);
 const drawBase=()=>{if(baseMap&&!mapMode&&map){L.geoJSON(baseMap,{style:{color:'#a6b5aa',weight:1,fillColor:'#e5e9d9',fillOpacity:1}}).addTo(map);map.attributionControl.addAttribution('<a href="https://www.naturalearthdata.com/">Natural Earth</a>')}};
 if(baseMap)drawBase();else fetch('./data/basemap.geojson').then(r=>r.json()).then(x=>{baseMap=x;drawBase()}).catch(()=>{});
 mapLayer=L.layerGroup().addTo(map);
 document.querySelector('#map-street').onclick=()=>{
  if(!map)return;
  if(mapTiles){map.removeLayer(mapTiles);mapTiles=null;document.querySelector('#map-street').textContent='거리 지도 켜기'}
  else{mapTiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(map);document.querySelector('#map-street').textContent='거리 지도 끄기'}
 };
 document.querySelector('#map-region').onchange=e=>{let v=e.target.value;if(v==='fr')map.setView([46.6,2.5],5);else if(v){let p=v.split(',').map(Number);map.setView(p,9)}};
 map.on('zoomend moveend',drawMarkers);drawMarkers();
}
function drawMarkers(){
 if(!map||!mapLayer)return;mapLayer.clearLayers();
 let rows=[];for(let s of data.schools){if(![s.koreanName,s.officialName,s.acronym,s.city,s.cityKo,s.qualifier].some(v=>norm(v).includes(norm(query))))continue;
  for(let l of locations[s.id]||[])rows.push({s,l,p:map.latLngToLayerPoint([l.lat,l.lon])})}
 let groups=[];for(let x of rows){let g=groups.find(g=>g[0].p.distanceTo(x.p)<32);if(g)g.push(x);else groups.push([x])}
 let labels=[];
 for(let g of groups){let {s,l,p}=g[0],approx=['city_only','historical_address'].includes(l.precision);
  let icon=L.divIcon({className:'',html:g.length>1?'<div class="map-pin" style="width:24px;height:24px;text-align:center;color:white;font-size:11px">'+g.length+'</div>':'<div class="map-pin '+(approx?'approx':'')+'"></div>',iconSize:g.length>1?[24,24]:[13,13]});
  let marker=L.marker([l.lat,l.lon],{icon,keyboard:true,title:g.map(x=>name(x.s)).join(', ')}).addTo(mapLayer);
  const content=g.map(x=>'<div><a href="#school/'+h(x.s.id)+'">'+h(name(x.s))+'</a><br>'+h(x.s.officialName)+' · '+h(x.s.acronym)+'<br>'+h(x.l.precision==='city_only'?'도시 위치 · 캠퍼스 미확인':x.l.precision==='historical_address'?'과거 주소 · 재확인 필요':x.l.city||'')+(x.l.address?'<br>'+h(x.l.address):'')+' · '+link(x.l.source,'좌표 출처')+'</div>').join('<hr>');
  marker.bindPopup(content);
  if(g.length===1&&map.getZoom()>=5){let w=Math.min(150,name(s).length*9+12);if(!labels.some(q=>Math.abs(q.x-p.x)<w+15&&Math.abs(q.y-p.y)<19)){marker.bindTooltip(h(name(s)),{permanent:true,direction:'right',offset:[8,0],className:'map-label'});labels.push(p)}}
  else marker.bindTooltip(h(g.length>1?g.length+'개 위치':name(s)));
 }
}
function mapPanel(){
 const regions=[['fr','프랑스 본토'],...['martinique','reunion'].flatMap(id=>(locations[id]||[]).map(l=>[l.lat+','+l.lon,school(id)?.koreanName||id]))];
 return '<section class="ext-panel"><div class="eyebrow">SCHOOL MAP</div><h3>학교 지도</h3><div class="ext-controls"><select id="map-region" aria-label="지도 지역">'+regions.map(([v,l])=>'<option value="'+h(v)+'">'+h(l)+'</option>').join('')+'</select><button class="ext-button" id="map-street">거리 지도 켜기</button></div>'+
 '<div id="school-map" aria-label="학교 위치 지도"></div><p class="map-note">초록색은 공식 좌표 또는 주소 변환 위치, 갈색은 과거 주소 또는 도시 수준 위치입니다. 가까운 위치는 묶어 표시합니다. 마커를 눌러 학교와 출처를 확인하세요. 거리 지도는 OpenStreetMap을 사용합니다. <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">지도 오류 신고 ↗</a></p></section>';
}
const originalResults=results;
results=function(){originalResults();if(map)drawMarkers()};
function eventRows(){
 return [...data.facts.filter(f=>f.date||f.startDate),...data.candidates.filter(c=>c.date&&c.change!=='removed'&&c.status!=='reviewed').map(c=>({...c,status:'review',evidence:[{sourceId:c.sourceId}]}))].map(f=>({...f,start:f.startDate||f.date,end:f.endDate||f.startDate||f.date,kind:f.category||'기타'}))
 .filter(f=>/^\d{4}-\d\d-\d\d$/.test(f.start)&&/^\d{4}-\d\d-\d\d$/.test(f.end));
}
function filteredEvents(){return eventRows().filter(f=>(calFilters.school==='all'||(f.schoolId||'national')===calFilters.school)&&(calFilters.type==='all'||f.kind===calFilters.type)&&(calFilters.status==='all'||f.status===calFilters.status))}
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
function eventInfo(f){return '<p><b>'+h(name(school(f.schoolId)))+' · '+h(f.kind)+'</b></p><p>'+(f.dateQualifier==='before'?'기한 전 · ':'')+h(f.start)+(f.end!==f.start?' ~ '+h(f.end):'')+' '+h(f.time||'시간 미확인')+'</p><p>'+h(safeKo(f)||f.title||'번역 검토 대기')+'</p>'+badge(f.status)+' <span>'+h(f.session||'학년도 미확인')+'</span>'+
 '<div class="ext-links">'+(f.schoolId?'<a class="ext-link" href="#school/'+h(f.schoolId)+'">학교 상세</a>':'')+(f.evidence||[]).map(e=>src(e.sourceId)?extLink(src(e.sourceId).url,'공식 출처'):'').join('')+'</div>'}
function calSelect(key,options){return '<select aria-label="'+h(key)+'" data-cal-filter="'+key+'">'+options.map(([v,l])=>'<option value="'+h(v)+'" '+(calFilters[key]===v?'selected':'')+'>'+h(l)+'</option>').join('')+'</select>'}
calendar=function(){
 let rows=filteredEvents(),all=eventRows(),types=[...new Set(all.map(f=>f.kind))],statuses=[...new Set(all.map(f=>f.status))];
 let controls='<div class="ext-controls"><button class="ext-button" data-cal-mode="list">목록형</button><button class="ext-button" data-cal-mode="month">캘린더형</button>'+
 calSelect('school',[['all','전체 학교'],['national','Parcoursup'],...data.schools.map(s=>[s.id,name(s)])])+calSelect('type',[['all','전체 유형'],...types.map(x=>[x,x])])+calSelect('status',[['all','전체 상태'],...statuses.map(x=>[x,status[x]||x])])+'</div>';
 let body='';
 if(calendarMode==='list'){body='<div class="calendar-list">'+rows.sort((a,b)=>a.start.localeCompare(b.start)).map(f=>'<button class="cal-event" data-event="'+h(f.id)+'" style="--event-color:'+(mapColors[f.kind]||'#617768')+'">'+h(f.start)+' · '+h(name(school(f.schoolId)))+' · '+h(f.kind)+' · '+h(f.ko)+'</button>').join('')+'</div>'}
 else{
  const y=selectedMonth.getFullYear(),m=selectedMonth.getMonth(),first=new Date(y,m,1),offset=(first.getDay()+6)%7,start=new Date(y,m,1-offset),today=iso(new Date());
  body='<div class="ext-controls"><button class="ext-button" data-month="-1">← 이전</button><b>'+y+'년 '+(m+1)+'월</b><button class="ext-button" data-month="1">다음 →</button><button class="ext-button" data-today>오늘</button></div><div class="calendar-grid">'+
  ['월','화','수','목','금','토','일'].map(x=>'<div class="cal-week">'+x+'</div>').join('');
  for(let i=0;i<42;i++){let d=new Date(start);d.setDate(start.getDate()+i);let key=iso(d);
   body+='<div class="cal-cell '+(d.getMonth()!==m?'outside ':'')+(key===today?'today':'')+'"><b>'+d.getDate()+'</b>'+
   rows.filter(f=>f.start<=key&&f.end>=key).map(f=>'<button class="cal-event '+(f.status!=='confirmed'?'draft ':'')+(f.end!==f.start?'period '+(key===f.start?'start':''):'')+'" style="--event-color:'+(mapColors[f.kind]||'#617768')+'" data-event="'+h(f.id)+'" data-tip="'+h([name(school(f.schoolId))+' · '+f.kind,f.start+(f.end!==f.start?' ~ '+f.end:'')+' '+(f.time||'시간 미확인'),f.ko||'',status[f.status]||f.status,src(f.evidence?.[0]?.sourceId)?.url||'출처 미확인'].join('\n'))+'">'+h(name(school(f.schoolId)))+'<br>'+h(f.kind)+(f.session!==2027?' · 과거/미확인':'')+'</button>').join('')+'</div>';
  }body+='</div>';
 }
 return page('KEY DATES','전형 일정표','실선은 확인 완료, 점선은 검토가 필요한 일정입니다. 일정을 누르면 상세 내용을 확인할 수 있습니다.',controls+body);
};
function manualView(){
 let rows=data.candidates.filter(c=>c.status!=='reviewed'),failed=data.sources.filter(s=>data.checks[s.id]&&data.checks[s.id].state!=='ok');
 return page('REVIEW CENTER','수동 확인 센터','GitHub에서 로그인한 저장소 관리자만 제출 내용을 반영할 수 있습니다.',
 '<section class="ext-panel"><h3>확인 및 등록</h3><div class="ext-links">'+issueLink('신규 정보 등록','신규 정보 등록')+workflowLink()+'</div></section>'+
 '<section class="panel"><div class="panel-head"><b>접근 실패 출처 · '+failed.length+'건</b></div>'+failed.slice(0,100).map(s=>'<div class="update-full"><b>'+h(name(school(s.schoolId)))+'</b><p>'+link(s.url,s.url)+'</p><p>'+h(data.checks[s.id]?.reason||'접근 실패')+' · '+h(stamp(data.checks[s.id]?.at))+'</p>'+issueLink('확인 결과 등록','접근 불가 확인',s.schoolId||'national',s.id)+'</div>').join('')+'</section>'+
 '<section class="panel"><div class="panel-head"><b>검토 후보</b></div>'+rows.slice(-50).reverse().map(c=>'<div class="update-full"><div class="fact-heading"><b>'+h(name(school(c.schoolId)))+' · '+h(c.category)+'</b>'+badge(c.status||'review')+'</div><p>'+h(safeKo(c)||'번역 검토 대기')+'</p><details><summary>프랑스어 원문</summary><p>'+h(c.quote)+'</p></details><div class="ext-links">'+issueLink('검토 및 승인','검토 완료 및 승인',c.schoolId||'',c.id)+issueLink('직접 확인','직접 확인 완료',c.schoolId||'',c.id)+issueLink('변경 없음','변경 없음',c.schoolId||'',c.id)+issueLink('접근 불가','접근 불가 확인',c.schoolId||'',c.id)+(src(c.sourceId)?extLink(src(c.sourceId).url,'공식 출처'):'')+'</div></div>').join('')+'</section>');
}
const oldRender=render;
render=function(){
 if(map){map.remove();map=null;mapLayer=null;mapTiles=null}
 let view=route().split('/')[0];
 if(view==='manual'||view==='help'){document.querySelectorAll('[data-nav]').forEach(a=>a.classList.toggle('active',a.dataset.nav===view));document.querySelector('#crumb').textContent=view.toUpperCase();app.innerHTML=view==='manual'?manualView():helpView();return}
 oldRender();
 if(view==='school'){let s=school(route().split('/')[1]);let head=app.querySelector('.detail-head');if(s&&head)head.insertAdjacentHTML('afterend',sourceLinks(s))}
 if(view==='schools'){let results=app.querySelector('#results');if(results){results.insertAdjacentHTML('beforebegin',mapPanel());mountMap()}}
 if(view==='updates')enhanceUpdates();
};
function enhanceUpdates(){
 app.querySelectorAll('.fact-card').forEach(el=>{el.classList.add('update-full')});
}
updates=function(){
 let rows=data.candidates.slice().reverse();
 return page('CHANGE LOG','신규 정보와 변경 기록','변경 전후 원문을 비교하고 검토 상태를 확인합니다.',
 '<section class="panel">'+rows.slice(0,updateLimit).map(c=>'<article class="update-full"><div class="fact-heading"><b>'+h(name(school(c.schoolId)))+' · '+h(c.category)+'</b>'+badge(c.status||'review')+'</div>'+
 '<div class="verify">'+h(stamp(c.at))+' · '+h(c.change)+'</div><div class="diff-grid"><div><b>이전</b><p>'+h(c.before||'이전 원문 기록 없음')+'</p></div><div><b>이후</b><p>'+h(safeKo(c)||'번역 검토 대기')+'</p><details><summary>프랑스어 원문</summary><p>'+h(c.quote)+'</p></details></div></div>'+
 (src(c.sourceId)?'<p>'+link(src(c.sourceId).url,src(c.sourceId).url)+'</p>':'')+
 '<div class="ext-links">'+issueLink('검토하기','검토 완료 및 승인',c.schoolId||'',c.id)+'</div></article>').join('')+
 (rows.length>updateLimit?'<button class="outline-button" id="more-updates">더 보기</button>':'')+'</section>'+
 '<section class="ext-panel"><h3>승인된 변경 이력</h3>'+data.facts.flatMap(f=>(f.history||[]).map(v=>'<div class="update-full"><b>'+h(name(school(f.schoolId)))+' · '+h(f.category)+'</b><div class="verify">'+h(stamp(v.at))+'</div><div class="diff-grid"><div>이전<p>'+h(safeHistory(v.before?.ko)||'최초 등록')+'</p></div><div>이후<p>'+h(safeHistory(v.after?.ko))+'</p></div></div></div>')).join('')+'</section>');
};
document.addEventListener('change',e=>{if(e.target.dataset.calFilter){calFilters[e.target.dataset.calFilter]=e.target.value;render()}});
document.addEventListener('click',e=>{let b=e.target.closest('button');if(!b)return;
 if(b.dataset.calMode){calendarMode=b.dataset.calMode;render()}
 if(b.dataset.month){selectedMonth=new Date(selectedMonth.getFullYear(),selectedMonth.getMonth()+Number(b.dataset.month),1);render()}
 if(b.hasAttribute('data-today')){selectedMonth=new Date();render()}
 if(b.dataset.event){let f=eventRows().find(x=>x.id===b.dataset.event);if(f)showDialog('일정 상세',eventInfo(f))}
});
const originalFact=fact;
fact=function(f){
 let html=originalFact(f),sid=f.schoolId||'national',source=(f.evidence||[])[0]?.sourceId;
 let controls='<div class="ext-controls"><span class="verify">정보 ID '+h(f.id)+'</span></div><div class="ext-links">'+
 issueLink('번역 수정','번역 수정',sid,f.id)+issueLink('정보 수정','기존 정보 수정',sid,f.id)+
 issueLink('직접 확인','직접 확인 완료',sid,f.id)+issueLink('변경 없음','변경 없음',sid,f.id)+issueLink('미공개 확인','미공개 확인',sid,f.id)+issueLink('접근 불가','접근 불가 확인',sid,f.id)+'</div>';
 return html.replace('</article>',(f.manualCheck?'<p class="verify">직접 확인 '+h(stamp(f.manualCheck.at))+' · '+h(f.manualCheck.action)+'</p>':'')+controls+'</article>');
};
function helpView(){
 const shot=(file,alt)=>'<img class="help-img" loading="lazy" src="./help/'+file+'.png" alt="'+h(alt)+'">';
 const section=(title,body)=>'<section class="ext-panel help-section"><h3>'+h(title)+'</h3>'+body+'</section>';
 const steps=items=>'<ol class="help-copy">'+items.map(x=>'<li>'+x+'</li>').join('')+'</ol>';
 return page('HELP GUIDE','사용 방법','공개 조회는 로그인 없이 가능합니다. 수정은 GitHub 저장소 관리자만 할 수 있습니다.',
 section('1. 접속 및 공유',steps(['이 사이트의 주소를 복사해 공유하세요. 방문자는 가입할 필요가 없습니다.','대시보드에서 등록 학교와 마지막 수집 상태를 확인하세요.'])+shot('dashboard','대시보드 화면'))+
 section('2. 학교 찾기와 비교',steps(['학교 데이터베이스에서 한국어명, 프랑스어명, 약칭 또는 도시를 검색하세요.','학교 카드를 누르면 공식 링크와 개별 출처가 보입니다. 지도 마커도 학교 상세로 연결됩니다.','학교 비교에서 학교를 선택하고 비교 추가를 누르세요.'])+shot('schools','학교 검색과 지도')+shot('detail','학교 상세와 공식 링크')+shot('compare','학교 비교'))+
 section('3. 일정 확인',steps(['일정표에서 목록형 또는 캘린더형을 선택하세요. 이전·다음으로 월을 이동합니다.','학교, 유형, 상태를 선택해 필터링하세요. 일정에 마우스를 올리거나 눌러 세부정보를 확인합니다. 모바일에서는 탭하세요.','점선은 검토 필요 일정입니다. 학년도와 출처를 함께 확인하세요.'])+shot('calendar','월간 일정표'))+
 section('4. 변경 기록과 수동 확인',steps(['변경 기록에서 이전·이후 정보와 원문을 비교하세요.','수동 확인 센터에서 공식 출처를 열고 해당 항목의 검토 버튼을 누르세요.','GitHub 양식에서 학교, 출처, 학년도와 작업을 확인하고 제출하세요. 직접 확인과 변경 없음은 선택한 항목에만 기록됩니다.'])+shot('updates','변경 기록 비교')+shot('manual','수동 확인 센터'))+
 section('5. 관리자 로그인과 등록',steps(['GitHub 저장소 관리자 링크를 열고 본인 GitHub 계정으로 로그인하세요. 사이트 전용 비밀번호는 없습니다.','신규 정보 등록 또는 학교 상세의 정보 수정·번역 수정 버튼을 누르세요. GitHub 양식에 공식 URL, 원문, 학년도를 입력하세요.','검토 완료 및 승인으로 제출해야 확정 정보가 됩니다. 기존 확정 정보는 자동 수집이 덮어쓰지 않습니다.','양식 제출 후 저장소 쓰기 권한을 확인하고 Actions가 갱신합니다. 실패하면 Actions의 실행 기록을 확인하세요.'])+shot('admin','관리자 안내 화면')+'<div class="ext-links">'+issueLink('신규 정보 등록','신규 정보 등록')+workflowLink()+'</div>')+
 section('6. 수동 수집과 자동 실행',steps(['관리자 안내에서 수집 실행 화면을 열고 Run workflow를 누르세요. all과 학교를 선택한 뒤 실행하세요.','매일 한국 시간 오전 9시 17분에 GitHub Actions가 실행을 예약합니다. GitHub 사정으로 지연될 수 있습니다.','컴퓨터를 꺼도 GitHub에서 실행됩니다. 수집 제한이나 403은 접근 불가로 표시됩니다.'])+
 '<div class="ext-links">'+workflowLink()+'</div>')+
 section('7. PDF와 프랑스어 원문',steps(['학교 상세에서 공식 PDF를 새 탭으로 여세요. PDF 주소와 공개 원문, 페이지 번호를 메모에 넣으세요.','신규 정보 등록 양식에 공식 URL과 원문을 입력하세요. PDF나 이미지 파일은 GitHub의 manual-files 폴더에 업로드하고 등록 양식에 파일 이름과 공식 URL을 입력하세요.','한국어 번역을 비우면 신규 자료는 무료 모델의 번역 초안으로 처리됩니다. 번역과 날짜는 직접 검토하세요.']))+
 section('8. 크롬 확장 설치',steps(['저장소의 Code → Download ZIP으로 파일을 내려받고 압축을 푸세요.','Chrome 주소창에 chrome://extensions를 입력하고 개발자 모드를 켜세요.','압축해제된 확장 프로그램 로드에서 chrome-extension 폴더를 선택하세요.','공식 공개 페이지에서 확장을 열고 본문 또는 선택 텍스트를 가져오세요. 학년도와 항목을 확인하고 기존 정보 비교를 누르세요.','공개 자료 확인을 체크하고 GitHub 검토 화면을 여세요. 로그인 후 제출하면 Actions에서 처리합니다.'])+
 shot('extension','크롬 확장 수집 화면')+(repoUrl()?extLink(repoUrl(),'저장소 열기'):''))+
 section('9. 배포와 현재 제한',steps(['공유 주소는 GitHub Pages 주소입니다. 저장소 Actions에서 실행 성공과 실패를 확인할 수 있습니다.','사이트에는 상시 서버나 직접 로그인 기능이 없습니다. GitHub가 관리자 권한을 확인합니다.','학교별 위치 중 공식 좌표 또는 주소를 확인하지 못한 곳은 도시 수준으로 표시됩니다. 지도 주소와 과거 자료는 다시 확인하세요.','수집이 차단된 페이지, 스캔 PDF와 일부 동적 페이지는 수동 확인이 필요합니다. 무료 번역은 검토가 필요합니다.'])));
}

function sourceCompare(s){
 const all=data.candidates.filter(c=>c.schoolId===s.id&&c.change!=='removed');
 const national=all.filter(c=>c.method==='official_api').slice(-4).reverse();
 const local=all.filter(c=>c.method!=='official_api').slice(-4).reverse();
 const col=(title,rows)=>'<div class="diff-grid-col"><b>'+h(title)+'</b>'+(rows.map(c=>'<p>'+h(safeKo(c)||c.quote)+' '+(src(c.sourceId)?extLink(src(c.sourceId).url,'출처'):'')+'</p>').join('')||'<p>비교할 자료 없음</p>')+'</div>';
 return '<section class="ext-panel"><h3>Parcoursup · 학교 출처 비교</h3><p class="map-note">최근 수집된 자료입니다. 서로 같은 항목인지와 학년도를 직접 확인하세요.</p><div class="diff-grid">'+col('Parcoursup',national)+col('학교 및 기타 공식 출처',local)+'</div></section>';
}
admin=function(){
 return page('ADMINISTRATION','관리자 안내','관리 작업은 GitHub에서 로그인하고 저장소 쓰기 권한으로 실행합니다.',
 '<section class="ext-panel"><h3>수집 실행</h3><p>전체 또는 특정 학교를 선택하고 Run workflow를 누르세요. 자동 수집은 매일 실행됩니다.</p><div class="ext-links">'+workflowLink()+extLink(repoUrl()+'/actions','전체 실행 기록')+'</div></section>'+
 '<section class="ext-panel"><h3>정보 등록 및 검토</h3><p>공개 공식 출처와 원문을 입력하고 GitHub 양식을 제출하세요. 승인 전에는 기존 확정 정보를 변경하지 않습니다.</p><div class="ext-links">'+issueLink('신규 정보 등록','신규 정보 등록')+issueLink('PDF 또는 원문 등록','PDF 또는 원문 등록')+issueLink('미공개 확인 등록','미공개 확인')+issueLink('공식 출처 추가','공식 출처 추가')+'<a class="ext-link" href="#manual">수동 확인 센터</a></div></section>'+
 '<section class="ext-panel"><h3>자동 실행과 설정</h3><p>수집 실행 화면의 Run workflow에서 schedule-settings를 선택해 1일, 2일, 7일 간격을 설정하세요. school-settings로 학교별 자동 수집을 켜거나 끌 수 있습니다.</p><div class="ext-links">'+workflowLink()+'<a class="ext-link" href="#help">사용 방법</a></div></section>'+
 '<section class="ext-panel"><h3>AI 분석과 품질 검토</h3><p>AI 분석은 기본적으로 꺼져 있습니다. 유료 실행 전 설정 안내와 예상 비용을 확인하세요.</p><div class="ext-links"><a class="ext-link" href="./research.html">2027 학교별 점검 결과</a>'+extLink(repoUrl()+'/blob/main/AI-SETUP-KO.md','AI 설정 안내')+extLink(repoUrl()+'/blob/main/QUALITY-REPORT.md','데이터 품질 보고서')+workflowLink()+'</div></section>'+
 '<section class="ext-panel"><h3>접근 실패 출처</h3><p>'+data.sources.filter(s=>data.checks[s.id]&&data.checks[s.id].state!=='ok').length+'건의 상태를 수동 확인 센터에서 확인하세요.</p><a class="ext-link" href="#manual">수동 확인 센터</a></section>');
};
fetch('./data/locations.json').then(r=>r.json()).then(x=>{
 locations=x;
 if(data&&route().split('/')[0]==='schools')render();
}).catch(()=>{});
