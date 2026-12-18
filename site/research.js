'use strict';
const el=(tag,text)=>{let n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
function anchor(url,label){let a=el('a',label||url);try{let u=new URL(url);if(u.protocol==='https:'&&!u.username&&!u.password){a.href=u.href;a.target='_blank';a.rel='noopener noreferrer'}}catch{}return a}
fetch('./data/research-2027-2026-12-18.json').then(r=>{if(!r.ok)throw Error();return r.json()}).then(r=>{
 let summary=document.querySelector('#summary');summary.replaceChildren(el('p',r.at.slice(0,10)+' 기준 · '+r.liveReadableSchools+'개 학교에서 직접 문서를 읽음 · '+r.reviewedSchools+'개 학교의 '+r.reviewedFacts+'개 항목 검토'));
 summary.append(el('p','전체 학교에 접근을 시도했습니다. 읽지 못한 출처는 수동 확인이 필요합니다. 새로 확인한 항목의 공개일은 확인되지 않았을 수 있습니다.'));
 summary.append(el('p','자동 수집 '+r.crawl.checked+'개 URL 중 성공 '+r.crawl.ok+'개, 실패 '+r.crawl.failed+'개. 신규 후보 '+r.crawl.new+'건은 검증된 정보 수와 다릅니다.'));
 let list=document.querySelector('#schools');
 Object.entries(r.schools).sort((a,b)=>a[1].name.localeCompare(b[1].name,'ko')).forEach(([id,s])=>{
  let d=el('details');d.className='ext-panel';d.append(el('summary',s.name+' · 직접 읽음 '+s.read+' / 실패 '+s.unavailable+' · 검토 '+s.reviewedFacts));
  let p=el('p');p.append(anchor('./index.html#school/'+id,'학교 상세')); // local link
  p.firstChild.href='./index.html#school/'+encodeURIComponent(id);p.firstChild.removeAttribute('target');d.append(p);
  for(let u of s.reviewedLinks){let a=el('p','검토한 공식 출처 · ');a.append(anchor(u));d.append(a)}
  for(let u of s.parcoursupLinks){let a=el('p','Parcoursup 색인 · ');a.append(anchor(u));d.append(a)}
  for(let x of s.sources){let p=el('p',(x.state==='read'?'읽기 성공':'접근 불가')+(x.reason?' · '+x.reason:'')+' · ');p.append(anchor(x.url));d.append(p)}
  list.append(d)
 })
}).catch(()=>document.querySelector('#summary').textContent='점검 기록을 불러오지 못했습니다.');
