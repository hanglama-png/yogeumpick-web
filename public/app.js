const $=id=>document.getElementById(id), esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const won=n=>Number.isFinite(n)?Math.round(n).toLocaleString('ko-KR')+'원':'미확인'
const avg=p=>won(p.total?p.total/12:null), link=p=>'https://mvnopick.com/?plan='+encodeURIComponent(p.id)
const dialog=document.querySelector('dialog')
function popup(html){$('body').innerHTML=html;dialog.showModal()}
function load(k){try{return JSON.parse(localStorage.getItem(k))||[]}catch{return []}}
let plans=[],meta={},mode=0,limit=12,lines=load('yp_my_lines'),fav=load('yp_saved_ids'),token=''
function save(){localStorage.setItem('yp_my_lines',JSON.stringify(lines));localStorage.setItem('yp_saved_ids',JSON.stringify(fav))}
const qualified=p=>p.status==='product_matched'&&p.total&&p.fee!==10
const presets=[
 ['추천 · 7GB+',p=>qualified(p)&&p.gb>=7],['와이파이 위주',p=>p.gb!=null&&p.gb<5],['출퇴근 15GB+',p=>p.gb>=15],['영상 3Mbps+',p=>p.qos>=3000],['통화 중심',p=>p.voice==='기본제공'],['장기 유지',p=>p.life],
 ['학생 · 5~10GB',p=>p.gb>=5&&p.gb<=10],['부모님 · 통화+3GB',p=>p.voice==='기본제공'&&p.gb>=3],['업무용 · 200분+',p=>p.voice>=200||p.voice==='기본제공'],['테더링 후보 · 50GB+',p=>p.gb>=50],
 ['10원 초저가',p=>p.fee===10],['전체 (10원 제외)',()=>true],['♥ 찜',p=>fav.includes(p.id)]]
const ranges=[0,5,10,30,Infinity]
for(let i=0;i<4;i++)presets.push([['5GB 미만','5~10GB 미만','10~30GB 미만','30GB 이상'][i],p=>qualified(p)&&p.gb!=null&&p.gb>=ranges[i]&&p.gb<ranges[i+1]])
function brand(b){
 const c=meta[b]||{}
 return `<div class="brand">${c.logo?`<img src="${esc(c.logo)}" alt="" onerror="this.nextElementSibling.style.display='inline-grid';this.remove()">`:''}<span class="mark" style="background:hsl(${b.charCodeAt(0)%360} 64% 37%);${c.logo?'display:none':''}">${esc(b.slice(0,2))}</span><b>${esc(b)}</b>${c.group?`<span class="tag">${c.group} 자회사</span>`:''}</div>`
}
const statusText={product_matched:'상품 일치',source_unavailable:'원문 연결 실패',redirected:'주소 변경',product_unresolved:'상품 미확인'}
function card(p){
 return `<article data-id="${esc(p.id)}">${brand(p.brand)}<h3>${esc(p.name)}</h3>
 <b>${p.gb==null?'용량 미확인':p.gb+'GB'}${p.daily?' + 매일 '+p.daily+'GB':''}</b> · ${p.net||'망 미확인'} · ${p.gen||'세대 미확인'} · ${p.qos?p.qos/1000+'Mbps':'소진 후 미확인'}
 <p>통화 ${typeof p.voice==='number'?p.voice+'분':p.voice??'미확인'} · 문자 ${typeof p.sms==='number'?p.sms+'건':p.sms??'미확인'}</p>
 <div class="price"><small>12개월 실평균가 예상　</small>${avg(p)}</div>
 <p>월 ${won(p.fee)} · ${p.life?'평생 할인 표기':p.months?p.months+'개월 후 '+won(p.after):'할인 기간 미확인'}<br>가격 수집 ${esc(p.observed_date)||'미확인'} · ${statusText[p.status]||'미검증'}</p>
 ${p.url?`<a class="primary" data-act="official" target="_blank" rel="noopener noreferrer" href="${esc(p.url)}">공식 확인 ↗</a>`:''}
 <button data-act="fav">${fav.includes(p.id)?'♥ 저장됨':'♡ 찜'}</button><button data-act="share">공유·퍼가기</button><button data-act="report">가격 제보</button></article>`
}
function render(){
 const key=$('q').value.trim().toLowerCase(),s=$('sort').selectedIndex
 const list=plans.filter(p=>(mode===10||mode===12||p.fee!==10)&&presets[mode][1](p)&&(!key||(p.brand+' '+p.name).toLowerCase().includes(key))&&(!$('net').value||p.net===$('net').value)&&(!$('gen').value||p.gen===$('gen').value))
 const rank=p=>s===2?-(p.gb??-1):s===1?p.fee??Infinity:p.total??Infinity
 list.sort((a,b)=>rank(a)-rank(b))
 $('count').textContent=presets[mode][0]+' · '+list.length+'건'+(mode===9?' (공유 한도 별도 확인)':'')
 $('cards').innerHTML=list.slice(0,limit).map(card).join('')||'조건에 맞는 요금제가 없습니다. 조건을 초기화해 보세요.'
 $('more').hidden=list.length<=limit
 document.querySelectorAll('[data-mode]').forEach(el=>el.classList.toggle('active',+el.dataset.mode===mode))
}
function reset(m){mode=m;limit=12;for(const id of ['net','gen','q'])$(id).value='';$('sort').selectedIndex=0;render()}
$('reset').onclick=()=>reset(0)
for(const id of ['net','gen','q','sort'])$(id).oninput=()=>{limit=12;render()}
$('more').onclick=()=>{limit+=12;render()}
async function copy(t){try{await navigator.clipboard.writeText(t);alert('복사했습니다.')}catch{prompt('복사할 내용',t)}}
function share(p){
 const url=link(p),title=p.brand+' '+p.name
 popup(`<h2>${esc(title)}</h2><button id="kakao">카카오톡 공유</button><button id="copy">링크 복사</button><h3>블로그 HTML 퍼가기</h3><textarea readonly id="code"></textarea><button id="embed">HTML 복사</button>`)
 $('code').value=`<a href="${url}" target="_blank" rel="noopener">${esc(title)} · 12개월 예상 월평균 ${avg(p)} (${esc(p.observed_date)} 수집) | 요금제픽</a>`
 $('copy').onclick=()=>copy(url);$('embed').onclick=()=>copy($('code').value)
 $('kakao').onclick=async()=>{
  try{
   if(window.Kakao?.isInitialized())return Kakao.Share.sendDefault({objectType:'feed',content:{title,description:'예상 월평균 '+avg(p),imageUrl:'https://mvnopick.com/assets/hero.webp',link:{webUrl:url,mobileWebUrl:url}}})
   if(navigator.share)return await navigator.share({title,url})
   prompt('링크를 복사해 카카오톡에 붙여 넣으세요.',url)
  }catch(e){if(e.name!=='AbortError')copy(url)}
 }
}
document.addEventListener('click',async e=>{
 const t=e.target.closest('button,a');if(!t)return
 const id=t.closest('article')?.dataset.id,p=plans.find(x=>x.id===id),act=t.dataset.act
 gtag('event','yp_click',{action:act||t.id||t.dataset.mode||t.getAttribute('href')?.split('?')[0]||'button',plan_id:id})
 if(t.hasAttribute('data-mode')){reset(+t.dataset.mode);if(mode>=13)$('find').scrollIntoView()}
 if(!p)return
 if(act==='fav'){fav=fav.includes(id)?fav.filter(x=>x!==id):fav.concat(id);save();render();if(dialog.open)popup(card(p))}
 if(act==='share')share(p)
 if(act==='report'){
  const price=prompt('공식 페이지에 표시된 월요금을 숫자로 입력하세요.')
  if(price===null)return
  if(!/^\d{1,6}$/.test(price))return alert('숫자만 입력하세요.')
  const r=await fetch('/api/report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,price:+price})}).catch(()=>null)
  alert(r?.ok?'제보가 접수되었습니다.':'접수하지 못했습니다.')
 }
})
const day=86400000, kst=()=>new Date(Date.now()+32400000).toISOString().slice(0,10)
function ics(l){
 const end=Date.parse(l.endDate),fmt=d=>new Date(d).toISOString().replace(/[-:]/g,'').split('.')[0]+'Z'
 const title=Array.from(l.name.replace(/[\\;,\r\n]/g,' ')).slice(0,10).join('')
 const body=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Yogeumpick//KR','BEGIN:VEVENT','UID:'+crypto.randomUUID()+'@mvnopick.com','DTSTAMP:'+fmt(Date.now()),'DTSTART:'+fmt(end),'DTEND:'+fmt(end+3600000),'SUMMARY:'+title+' 할인 종료','BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:할인 종료 7일 전','TRIGGER:-P7D','END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n')
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([body],{type:'text/calendar;charset=utf-8'}));a.download='yogeumpick.ics';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
function mine(){
 $('mine').innerHTML=lines.map((l,i)=>{
 const n=(Date.parse(l.endDate)-Date.parse(kst()))/day
 return `<p><b>${esc(l.name)} · ${n===0?'D-Day':n>0?'D-'+n:'종료'}</b> 월 ${won(+l.fee)} · ${esc(l.endDate)} <button data-ics="${i}">구글·아이폰 7일 전 알림 (.ics)</button><button data-del="${i}">삭제</button></p>`
 }).join('')
}
$('mine').onclick=e=>{const d=e.target.dataset;if(d.ics)ics(lines[d.ics]);if(d.del){lines.splice(+d.del,1);save();mine()}}
$('add').onsubmit=e=>{e.preventDefault();let f=new FormData(e.target);lines.push({name:f.get('label'),fee:+f.get('fee'),endDate:f.get('end')});save();mine();e.target.reset()}
mine()
function script(src,onload){const s=document.createElement('script');s.src=src;s.onload=onload;document.head.append(s)}
if(SETTINGS.kakaoKey)script('https://t1.kakaocdn.net/kakao_js_sdk/2.7.4/kakao.min.js',()=>Kakao.init(SETTINGS.kakaoKey))
async function sync(post=false){
 const r=await fetch('/api/sync',{method:post?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:post?JSON.stringify({lines,favorites:fav}):undefined})
 if(!r.ok)throw Error('인증 또는 동기화 실패. 다시 로그인하세요.')
 return r.json()
}
script('https://accounts.google.com/gsi/client',()=>{
 google.accounts.id.initialize({client_id:'922640095405-nl2m6ingvuqhhmh3oml8tdg152mphhhd.apps.googleusercontent.com',callback:async r=>{
  token=r.credential
  try{$('email').textContent=(await sync()).email;$('cloud').hidden=false;$('signin').hidden=true}catch(e){alert(e.message)}
 }})
 google.accounts.id.renderButton($('signin'),{theme:'outline',size:'large'})
})
$('logout').onclick=()=>{token='';$('cloud').hidden=true;$('signin').hidden=false;google.accounts.id.disableAutoSelect()}
$('pull').onclick=async()=>{if(confirm('이 브라우저의 회선과 찜을 계정 내용으로 교체할까요?'))try{const {data}=await sync();lines=data.lines||[];fav=data.favorites||[];save();mine();render()}catch(e){alert(e.message)}}
$('push').onclick=async()=>{if(confirm('계정의 회선과 찜을 현재 목록으로 교체할까요?'))try{await sync(true);alert('저장했습니다.')}catch(e){alert(e.message)}}
$('shop').innerHTML=['갤럭시 S','아이폰','갤럭시 A','갤럭시 Z'].map(n=>`<a data-act="coupang" class="tile" target="_blank" rel="sponsored noopener noreferrer" referrerpolicy="no-referrer" href="${esc(SETTINGS.coupang[n]||'https://www.coupang.com/np/search?q='+encodeURIComponent(n+' 자급제'))}"><img src="/phone.svg" alt="" referrerpolicy="no-referrer">${n} 자급제 ↗</a>`).join('')
fetch('/api/visit',{method:'POST'}).then(r=>r.json()).then(x=>$('visits').textContent=`오늘 ${x.today} · 누적 ${x.total} 방문 (한국시간, 브라우저별 하루 1회)`).catch(()=>$('visits').textContent='방문 통계 미연결')
async function start(){
 const [data,cs]=await Promise.all(['plans-live','carriers-meta'].map(n=>fetch('/data/'+n+'.json').then(r=>r.json())))
 plans=data.plans;meta=Object.fromEntries(cs.map(c=>[c.name,c]))
 $('stamp').textContent=`가격 수집일은 상품별 표시 · 동기화 ${new Date(data.synced_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})} KST`
 presets.forEach(([name,test],i)=>{
 if(i<13)$(i>=6&&i<10?'ages':'modes').innerHTML+=`<button data-mode="${i}">${name}</button>`
 else{const p=plans.filter(test).sort((a,b)=>a.total-b.total)[0];$('low').innerHTML+=`<button data-mode="${i}">${name}<strong>${p?avg(p):'미확인'}</strong>${esc(p?.brand)}</button>`}
 })
 render()
 const id=new URLSearchParams(location.search).get('plan'),p=plans.find(x=>x.id===id)
 if(id)popup(p?card(p):'현재 목록에 없는 요금제입니다.')
}
start().catch(e=>{$('stamp').textContent='요금제를 불러오지 못했습니다. 다시 시도해 주세요.';console.error(e)})
