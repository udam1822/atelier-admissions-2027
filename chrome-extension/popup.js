const $=id=>document.getElementById(id);
let schools=[],captured=false;
const msg=s=>$('message').textContent=s;
fetch(chrome.runtime.getURL('schools.json')).then(r=>r.json()).then(s=>{schools=s;$('school').replaceChildren(...s.map(x=>new Option(x.koreanName+' · '+x.officialName,x.id)))}).catch(()=>msg('학교 목록을 읽을 수 없습니다.'));
function matches(a,b){return a.replace(/^www\./,'')===b.replace(/^www\./,'')||a.endsWith('.'+b)}
async function capture(selected){
 try{
  captured=false;$('save').disabled=true;$('consent').checked=false;
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});const u=new URL(tab.url);
  if(u.protocol!=='https:'||u.username||u.password||/login|auth|connexion|compte|private|profil|candidature|backoffice/i.test(decodeURIComponent(u.pathname)))throw Error('공개 공식 페이지에서만 사용하세요.');
  for(const k of [...u.searchParams.keys()]){if(/^utm_|^(fbclid|gclid)$/i.test(k))u.searchParams.delete(k);else if(!['g_ta_cod','g_ti_cod'].includes(k))throw Error('개인정보가 포함될 수 있는 URL입니다.')}
  u.hash='';
  const list=schools.filter(s=>{try{return matches(u.hostname,new URL(s.homepage).hostname)}catch{return false}});
  if(!list.length&&!/(^|\.)parcoursup\.gouv\.fr$/.test(u.hostname))throw Error('등록된 공식 출처만 허용됩니다.');
  const [res]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:only=>{
   if(document.querySelector('input[type=password],a[href*="/logout"],a[href*="/deconnexion"]'))return {error:'로그인 상태 페이지는 수집하지 않습니다.'};
   const root=document.querySelector('main,article,[role=main]')||document.body;
   const excluded='form,input,textarea,select,button,script,style,nav,header,footer,aside,[contenteditable],[hidden],[aria-hidden=true]';
   const visible=e=>e&&!e.closest(excluded)&&e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';
   let text='';
   if(only){const s=getSelection();if(!s||s.isCollapsed||!root.contains(s.anchorNode)||!root.contains(s.focusNode)||!visible(s.anchorNode.parentElement)||!visible(s.focusNode.parentElement))return {error:'공개 본문을 선택하세요.'};text=s.toString()}
   else{const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),parts=[];let n;while(n=walk.nextNode()){if(visible(n.parentElement)&&n.textContent.trim())parts.push(n.textContent.trim());if(parts.length>=3000)break}text=parts.join('\n')}
   const redact=s=>s.replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|\b(?:\+33|0)[1-9](?:[ .-]?\d{2}){4}\b/g,'[개인정보 제외]');
   return {text:redact(text.slice(0,30000)),title:redact(document.title),links:[...root.querySelectorAll('a[href]')].filter(visible).map(a=>a.href).filter(h=>/\.pdf(?:[?#]|$)/i.test(h)).slice(0,20)};
  },args:[selected]});
  const d=res.result;if(d.error)throw Error(d.error);
  $('url').value=u.href;$('title').value=d.title;$('text').value=d.text;
  if(list.length===1)$('school').value=list[0].id;
  $('links').textContent='';for(const l of d.links){const p=document.createElement('p');p.textContent=l;$('links').append(p)}
  captured=true;msg('본문과 출처를 확인한 후 내려받으세요. 서버로 자동 전송하지 않습니다.');
 }catch(e){msg(e.message)}
}
$('full').onclick=()=>capture(false);$('selection').onclick=()=>capture(true);
$('consent').onchange=()=>$('save').disabled=!(captured&&$('consent').checked);
$('save').onclick=()=>{
 if(!captured||!$('consent').checked)return;
 const entry={schoolId:$('school').value,url:$('url').value,text:$('text').value,publicConfirmed:true};
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify([entry],null,2)],{type:'application/json'}));a.download='atelier-manual.json';a.click();msg('다운로드한 내용을 저장소 manual.json에 합쳐 저장하세요.');
};
