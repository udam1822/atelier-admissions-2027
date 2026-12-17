const $=id=>document.getElementById(id);
const repo='https://github.com/udam1822/atelier-admissions-2027';
const publicState='https://udam1822.github.io/atelier-admissions-2027/data/state.json';
let schools=[],captured=false;
const cats=['지원 자격','학력 조건','외국인 지원','프랑스어','지원 시작','지원 마감','서류 제출','포트폴리오','실기 시험','필기 시험','면접','합격 발표','등록 마감','오픈캠퍼스','지원 비용','교육과정','기타'];
const msg=s=>$('message').textContent=s;
$('category').replaceChildren(...cats.map(x=>new Option(x,x)));
fetch(chrome.runtime.getURL('schools.json')).then(r=>r.json()).then(s=>{
 schools=s;$('school').replaceChildren(new Option('학교 선택',''),...s.map(x=>new Option(x.koreanName+' · '+x.officialName,x.id)));
}).catch(()=>msg('학교 목록을 읽을 수 없습니다.'));
const sensitive=/login|auth|connexion|compte|private|profil|candidature|backoffice/i;
function matches(a,b){return a.replace(/^www\./,'')===b.replace(/^www\./,'')||a.endsWith('.'+b)}
function official(u){return /(^|\.)parcoursup\.gouv\.fr$/.test(u.hostname)||schools.some(s=>{try{return matches(u.hostname,new URL(s.homepage).hostname)}catch{return false}})}
function cleanUrl(raw){
 let u=new URL(raw);
 if(u.protocol!=='https:'||u.username||u.password||sensitive.test(decodeURIComponent(u.pathname))||!official(u))throw Error('등록된 공개 공식 페이지에서만 사용할 수 있습니다.');
 for(let k of [...u.searchParams.keys()]){if(/^utm_|^(fbclid|gclid)$/i.test(k))u.searchParams.delete(k);else if(!['g_ta_cod','g_ti_cod'].includes(k)||!/^\d+$/.test(u.searchParams.get(k)))throw Error('비공개 정보가 포함될 수 있는 주소입니다.')}
 u.hash='';return u
}
function classify(s){return /portfolio/i.test(s)?'포트폴리오':/entretien|jury/i.test(s)?'면접':/épreuve écrite|examen écrit/i.test(s)?'필기 시험':/épreuve pratique|expression plastique/i.test(s)?'실기 시험':/date limite|clôture|dernier jour/i.test(s)?'지원 마감':/français|delf|tcf/i.test(s)?'프랑스어':/dossier|document/i.test(s)?'서류 제출':/diplôme|baccalauréat/i.test(s)?'학력 조건':'기타'}
async function capture(selected){
 try{
  captured=false;$('submit').disabled=true;$('compare').disabled=true;$('consent').checked=false;
  let [tab]=await chrome.tabs.query({active:true,currentWindow:true}),u=cleanUrl(tab.url);
  let [r]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:only=>{
   if(document.querySelector('input[type=password],a[href*="/logout"],a[href*="/deconnexion"]'))return {error:'로그인 상태 페이지는 수집하지 않습니다.'};
   let root=document.querySelector('main,article,[role=main]')||document.body;
   let excluded='form,input,textarea,select,button,script,style,nav,header,footer,aside,[contenteditable],[hidden],[aria-hidden=true]';
   const visible=e=>e&&!e.closest(excluded)&&e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';
   let text='';
   if(only){let s=getSelection();if(!s||s.isCollapsed||!root.contains(s.anchorNode)||!root.contains(s.focusNode)||!visible(s.anchorNode.parentElement)||!visible(s.focusNode.parentElement))return {error:'공개 본문을 선택하세요.'};text=s.toString()}
   else{let w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),parts=[],n;while(n=w.nextNode()){if(visible(n.parentElement)&&n.textContent.trim())parts.push(n.textContent.trim());if(parts.length>=3000)break}text=parts.join('\n')}
   const redact=s=>s.replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|\b(?:\+33|0)[1-9](?:[ .-]?\d{2}){4}\b|(?:mot de passe|identifiant|adresse personnelle)\s*[:=]\s*\S+/gi,'[개인정보 제외]');
   return {text:redact(text.slice(0,12000)),title:redact(document.title),links:[...root.querySelectorAll('a[href]')].filter(visible).map(a=>a.href).filter(h=>/\.(pdf|docx?|xlsx?)(?:[?#]|$)/i.test(h)).slice(0,20)};
  },args:[selected]});
  let d=r.result;if(d.error)throw Error(d.error);
  $('url').value=u.href;$('title').value=d.title;$('text').value=d.text;$('category').value=classify(d.text);
  let matching=schools.filter(s=>{try{return matches(u.hostname,new URL(s.homepage).hostname)}catch{return false}});
  $('school').value=matching.length===1?matching[0].id:'';
  $('links').replaceChildren();
  for(let raw of d.links){try{let x=cleanUrl(raw),b=document.createElement('button');b.textContent='첨부 주소 사용 · '+x.pathname;b.onclick=()=>{$('url').value=x.href};$('links').append(b)}catch{}}
  captured=true;$('compare').disabled=false;$('submit').disabled=!$('consent').checked;msg('학교와 학년도, 원문을 직접 확인하세요.');
 }catch(e){msg(e.message)}
}
$('full').onclick=()=>capture(false);$('selection').onclick=()=>capture(true);
$('consent').onchange=()=>$('submit').disabled=!(captured&&$('consent').checked);
$('compare').onclick=async()=>{
 try{if(!$('school').value)throw Error('학교를 선택하세요.');msg('공개 데이터를 확인하는 중입니다.');
 let r=await fetch(publicState,{credentials:'omit',cache:'no-cache'});if(!r.ok)throw Error('데이터 조회 실패');let s=await r.json();
 let rows=[...s.facts.filter(f=>f.schoolId===$('school').value).map(f=>({...f,text:f.ko||f.fr})),
 ...s.candidates.filter(c=>c.schoolId===$('school').value&&c.category===$('category').value).slice(-8).reverse().map(c=>({...c,text:c.ko||c.quote}))];
 $('matches').replaceChildren();
 for(let x of rows.slice(0,15)){let b=document.createElement('button');b.textContent=x.category+' · '+(x.text||'').slice(0,100);b.onclick=()=>{$('reference').value=x.id;$('action').value=x.fr?'기존 정보 수정':'검토 완료 및 승인';msg('기존 정보 ID를 선택했습니다.')};$('matches').append(b)}
 msg(rows.length?'비교 항목을 선택하면 정보 ID가 채워집니다.':'비교할 항목이 없습니다.');
 }catch(e){msg(e.message)}
};
$('submit').onclick=()=>{
 try{
  if(!captured||!$('consent').checked||!$('school').value)throw Error('학교와 공개 자료 확인이 필요합니다.');
  let text=$('text').value.trim(),ko=$('ko').value.trim(),sid=$('school').value,s=schools.find(x=>x.id===sid);
  if(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|mot de passe\s*[:=]|adresse personnelle\s*[:=]/i.test(text+' '+ko))throw Error('개인정보를 삭제하세요.');
  if(text.length+ko.length>3000)throw Error('GitHub 화면 연결을 위해 본문을 3,000자 이하로 줄이세요.');
  let q=new URLSearchParams({template:'review.yml',title:'[입시 검토] '+s.koreanName,action:$('action').value,school:s.id+' | '+s.koreanName,
   reference:$('reference').value,source:$('url').value,year:$('year').value,category:$('category').value,french:text,korean:ko});
  chrome.tabs.create({url:repo+'/issues/new?'+q});msg('GitHub에서 내용을 확인하고 제출하세요.');
 }catch(e){msg(e.message)}
};
$('progress').onclick=()=>chrome.tabs.create({url:repo+'/actions'});
