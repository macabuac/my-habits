const $=s=>document.querySelector(s), key='myhabits-v1';
const day=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const parse=s=>new Date(s+'T12:00:00'); const shift=(s,n)=>{let d=parse(s);d.setDate(d.getDate()+n);return day(d)};const today=()=>day();const uid=()=>crypto.randomUUID();
const make=(name,icon,color,period,category)=>({id:uid(),name,icon,color,period,category,type:'yes',target:1,unit:'',reminder:'',created:today(),logs:{},pauses:[]});
let state;try{state=JSON.parse(localStorage.getItem(key))}catch{};state ||= {habits:[make('Running','🏃','#83b99a','weekly','Fitness'),make('Medication','💊','#ac96df','daily','Health'),make('Vitamins','☀️','#d8b66c','daily','Health'),make('Water floss','🦷','#78b9df','daily','Health')],mood:{},updated:0};
const metaKey='myhabits-icloud-meta', recoveryKey='myhabits-before-restore';
let meta={};try{meta=JSON.parse(localStorage.getItem(metaKey))||{}}catch{}
let tab='today',editId=null,logContext=null,filter='All',selectedYear=new Date().getFullYear();
let notice='';
let selectedDate=today(), habitLayout=meta.layout==='detail'?'detail':'compact';
function monthStart(d){return d.slice(0,7)+'-01'}
function monthEnd(d){let t=parse(d);return day(new Date(t.getFullYear(),t.getMonth()+1,0))}
function moveMonth(n){let d=parse(monthStart(selectedDate));d.setMonth(d.getMonth()+n);let first=day(d);if(first>= '1900-01-01'&&first<=today()){selectedDate=first.slice(0,7)===today().slice(0,7)?today():first;render()}}
function pickDate(d){if(isDate(d)&&d<=today()){selectedDate=d;render()}}
function canLog(h,d){return isDate(d)&&d<=today()&&!paused(h,d)}
function writeLog(h,d,value){
  if(!h||!canLog(h,d)||!Number.isFinite(value)||value<0)return false;
  if(value>0){h.logs[d]=value;if(d<h.created)h.created=d;}else delete h.logs[d];
  save();return true;
}
function humanDay(d){return parse(d).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})}

function hasRecovery(){try{return !!localStorage.getItem(recoveryKey)}catch{return false}}
try{localStorage.setItem(key,JSON.stringify(state))}catch{notice='Local storage unavailable. Export your data before closing.'}
function setMeta(next){meta={...meta,...next};try{localStorage.setItem(metaKey,JSON.stringify(meta))}catch{notice='Could not save device preferences.'}}
function formatTime(ms){return ms?new Date(ms).toLocaleString():'No recorded edits yet'}
function report(message){notice=message;render()}
function backupData(){return JSON.stringify({format:'my-habits',version:2,exportedAt:Date.now(),...state},null,2)}
function backupName(){return 'My-Habits-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+uid().slice(0,8)+'.json'}
function isDate(x){return typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!isNaN(parse(x))&&day(parse(x))===x&&x>='1900-01-01'&&x<='9999-12-31'}
function record(x){return x!==null&&typeof x==='object'&&!Array.isArray(x)}
function validateBackup(raw){
  if(!record(raw)|| (raw.format!==undefined&&raw.format!=='my-habits') || (raw.version!==undefined&&raw.version!==2) || !Array.isArray(raw.habits)||!record(raw.mood))throw Error('Not a supported My Habits backup.');
  const ids=new Set();
  const habits=raw.habits.map(h=>{
    if(!record(h)||typeof h.id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(h.id)||ids.has(h.id)||typeof h.name!=='string'||!h.name.trim()||!['yes','number','avoid','once'].includes(h.type)||!['daily','weekly','monthly'].includes(h.period)||!Number.isFinite(h.target)||h.target<=0||!isDate(h.created)||!/^#[0-9a-f]{6}$/i.test(h.color)||!record(h.logs)||!Array.isArray(h.pauses))throw Error('A habit has invalid or duplicate data.');
    ids.add(h.id);
    const logs={};for(const [d,v] of Object.entries(h.logs)){if(!isDate(d)||!Number.isFinite(v)||v<0)throw Error('Invalid habit entry.');if(v>0)logs[d]=v}
    const pauses=h.pauses.map(p=>{if(!record(p)||!isDate(p.start)||(p.end!==null&&!isDate(p.end)))throw Error('Invalid pause dates.');return {start:p.start,end:p.end}});
    return {id:h.id,name:h.name,icon:typeof h.icon==='string'?h.icon:'✨',category:typeof h.category==='string'?h.category:'Personal',type:h.type,period:h.period,target:h.target,unit:typeof h.unit==='string'?h.unit:'',color:h.color,reminder:typeof h.reminder==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(h.reminder)?h.reminder:'',created:h.created,logs,pauses};
  });
  const mood={};for(const [d,v] of Object.entries(raw.mood)){if(!isDate(d)||!Number.isInteger(v)||v<1||v>5)throw Error('Invalid mood entry.');mood[d]=v}
  if(!Number.isFinite(raw.updated)||raw.updated<0||raw.updated>8640000000000000)throw Error('Invalid backup modification date.');
  return {habits,mood,updated:raw.updated};
}
function restoreSnapshot(next){
  const count=next.habits.reduce((n,h)=>n+Object.keys(h.logs).length,0);
  const warning=next.updated<state.updated?'WARNING: This backup is older than the data on this device.\n':next.updated===state.updated?'This backup has the same modification time; contents may differ.\n':'This file is newer, but independent edits on this device may still be lost.\n';
  if(!confirm(warning+'Replace this device’s entire history? No automatic merge.\nLocal: '+formatTime(state.updated)+'\nBackup: '+formatTime(next.updated)+'\n'+next.habits.length+' habits, '+count+' habit entries, '+Object.keys(next.mood).length+' mood entries.\nA local recovery copy will be kept.'))return;
  try{
    localStorage.setItem(recoveryKey,JSON.stringify(state));
    localStorage.setItem(key,JSON.stringify(next));
    state=next; filter='All'; notified.clear();setMeta({lastRestore:Date.now()});report('Backup restored. Your previous local data is available as a recovery copy.');
  }catch(e){report('Restore could not finish: '+e.message+'. Export your current data before retrying.')}
}
async function shareBackup(){
  const data=backupData(),name=backupName(),revision=state.updated;
  try{
    const file=new File([data],name,{type:'application/json'});
    if(navigator.share&&navigator.canShare&&navigator.canShare({files:[file]})){
      await navigator.share({files:[file]});
      setMeta({lastExport:Date.now(),exportedRevision:revision});report('Share finished. Verify the file in iCloud Drive; the app cannot confirm it was saved.');
      return;
    }
  }catch(e){if(e.name==='AbortError'){report('Sharing cancelled. No backup confirmed.');return}}
  download(name,data,'application/json');setMeta({lastExport:Date.now(),exportedRevision:revision});report('Backup download requested. Move the JSON file to iCloud Drive / My Habits.');
}
function backupReminder(){return meta.reminder!==false&&state.updated>0&&(!meta.lastExport||Date.now()-meta.lastExport>7*86400000)&&state.updated!==meta.exportedRevision}

const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function save(){state.updated=Math.max(Date.now(),state.updated+1);try{localStorage.setItem(key,JSON.stringify(state));notice=''}catch{notice='Local storage is full or unavailable. Export immediately before closing.'}render()}
const paused=(h,d)=>h.pauses.some(p=>p.start<=d&&(!p.end||d<=p.end));const active=h=>!h.pauses.some(p=>!p.end);
function bounds(h,d){if(h.type==='once')return [h.created,'9999-12-31'];if(h.period==='daily')return[d,d];let t=parse(d);if(h.period==='weekly'){let s=shift(d,-((t.getDay()+6)%7));return[s,shift(s,6)]}return[day(new Date(t.getFullYear(),t.getMonth(),1)),day(new Date(t.getFullYear(),t.getMonth()+1,0))]}
function total(h,d){let [a,b]=bounds(h,d);return Object.entries(h.logs).reduce((s,[k,v])=>s+(k>=a&&k<=b?Number(v):0),0)}
function streak(h){if(h.type==='once')return {current:total(h,today())>=h.target?1:0,best:total(h,today())>=h.target?1:0,rate:total(h,today())>=h.target?100:0};let d=today(),run=0,best=0,current=0,ok=0,n=0,first=true,chain=true;for(let i=0;i<20000&&d>=h.created;i++){let [a,b]=bounds(h,d),start=a<h.created?h.created:a,end=b>today()?today():b;let allPaused=true;for(let x=start;x<=end;x=shift(x,1)){if(!paused(h,x)){allPaused=false;break}}if(!allPaused){let success=total(h,d)>=h.target;if(success){run++;best=Math.max(best,run);ok++;if(chain)current++}else if(!(first&&b>=today())){run=0;chain=false}if(success||b<today())n++;first=false}d=shift(a,-1)}return{current,best,rate:n?Math.round(ok/n*100):0}}
function calendarCell(h,d,annual=false){
  let v=h.logs[d]||0,disabled=!canLog(h,d),current=d===selectedDate;
  return `<button type="button" class="cell ${disabled?'future':''} ${paused(h,d)?'paused-cell':''} ${v?'logged':''} ${current?'selected-day':''} ${d===today()?'today-cell':''}" style="--habit-color:${esc(h.color)}" title="${esc(h.name)} · ${d}: ${v}" aria-label="${esc(h.name)}, ${humanDay(d)}, ${v?v+(h.unit?' '+esc(h.unit):' logged'):'not logged'}" data-log="${esc(h.id)}" data-day="${d}" ${disabled?'disabled':''}>${annual?'':parse(d).getDate()}</button>`
}
function grid(h,annual=false){
  if(annual){
    let start=`${selectedYear}-01-01`,count=Math.round((parse(`${selectedYear+1}-01-01`)-parse(start))/86400000),out='';
    for(let i=0;i<count;i++)out+=calendarCell(h,shift(start,i),true);
    return `<div class="annual">${out}</div>`
  }
  let start=monthStart(selectedDate),end=monthEnd(selectedDate),offset=(parse(start).getDay()+6)%7,out='';
  for(let i=0;i<offset;i++)out+='<span class="empty-day" aria-hidden="true"></span>';
  for(let d=start;d<=end;d=shift(d,1))out+=calendarCell(h,d);
  let count=offset+parse(end).getDate();for(let i=count;i<42;i++)out+='<span class="empty-day" aria-hidden="true"></span>';
  return `<div class="month-grid"><div class="weekdays" aria-hidden="true">${['M','T','W','T','F','S','S'].map(d=>'<span>'+d+'</span>').join('')}</div><div class="grid">${out}</div></div>`
}
function logButton(h,d){let amount=h.logs[d]||0;return `<button type="button" class="quick-log ${amount?'is-done':''}" style="--habit-color:${esc(h.color)}" data-log="${esc(h.id)}" data-day="${d}" aria-label="${esc(h.name)}, log ${humanDay(d)}" title="Log ${humanDay(d)}" ${canLog(h,d)?'':'disabled'}>${h.type==='number'?'+':amount?'✓':'＋'}</button>`}
function compactCard(h){
  let t=total(h,selectedDate),s=streak(h);
  return `<article class="habit-tile" style="--habit-color:${esc(h.color)}"><div class="tile-heading"><span class="habit-icon">${esc(h.icon)}</span><button class="tile-name" data-edit="${esc(h.id)}" title="Edit ${esc(h.name)}">${esc(h.name)}</button></div><div class="tile-meta"><span>${h.type==='once'?'Once':h.period} · ${t}/${h.target}</span>${logButton(h,selectedDate)}</div>${grid(h)}<button class="tile-detail" data-detail="${esc(h.id)}">${active(h)?s.current+' streak':'Paused'} <span>Details ›</span></button></article>`
}
function card(h,stats=false){let d=stats?today():selectedDate,t=total(h,d),s=streak(h);return `<article class="card" id="habit-${esc(h.id)}"><div class="row"><div><strong>${esc(h.icon)} ${esc(h.name)}</strong><br><small>${esc(h.category)} · ${h.type==='once'?'One-time':h.period} ${active(h)?'':'· Paused'}</small></div>${stats?'':logButton(h,d)}</div><p class="row"><small>${t} / ${h.target} ${esc(h.unit||'completed')}</small><small>${s.current} period streak</small></p><div class="bar"><div style="width:${Math.min(100,t/h.target*100)}%;background:${esc(h.color)}"></div></div>${grid(h,stats)}${stats?`<small>Longest: ${s.best} periods · Completion: ${s.rate}%</small>`:`<div class="row"><button data-edit="${h.id}">Edit</button><button data-pause="${h.id}">${active(h)?'Pause':'Resume'}</button><button class="danger" data-delete="${h.id}">Delete</button></div>`}</article>`}
function dashboard(){
 let hs=state.habits.filter(h=>filter==='All'||h.category===filter),available=hs.filter(h=>canLog(h,selectedDate)),done=available.filter(h=>h.logs[selectedDate]>0).length;
 let cats=['All',...new Set(state.habits.map(h=>h.category).filter(Boolean))];
 let label=parse(selectedDate).toLocaleDateString(undefined,{month:'long',year:'numeric'});
 return `<div class="dashboard-top"><div class="month-navigation"><button data-month="-1" aria-label="Previous month" ${monthStart(selectedDate)==='1900-01-01'?'disabled':''}>‹</button><h2>${label}</h2><button data-month="1" aria-label="Next month" ${monthStart(selectedDate)===monthStart(today())?'disabled':''}>›</button></div><div class="date-toolbar"><label for="logDate">Log date</label><input id="logDate" type="date" min="1900-01-01" max="${today()}" value="${selectedDate}"><button id="todayDate" ${selectedDate===today()?'disabled':''}>Today</button></div><div class="overview-summary"><span><b>${done}/${available.length}</b> logged on ${humanDay(selectedDate)}</span><div class="layout-toggle"><button data-layout="compact" class="${habitLayout==='compact'?'chosen':''}" aria-label="Compact grid view" aria-pressed="${habitLayout==='compact'}">▦ Grid</button><button data-layout="detail" class="${habitLayout==='detail'?'chosen':''}" aria-label="Detailed list view" aria-pressed="${habitLayout==='detail'}">☰ List</button></div></div><div class="category-strip" aria-label="Habit categories">${cats.map(c=>`<button data-category="${esc(c)}" aria-pressed="${filter===c}" class="${filter===c?'chosen':''}">${esc(c)}</button>`).join('')}</div><small class="calendar-hint">Tap a date to log or undo. The + button logs the selected date.</small></div><div class="${habitLayout==='compact'?'habit-tiles':'habit-list'}">${hs.map(h=>habitLayout==='compact'?compactCard(h):card(h)).join('')||'<p class="muted">No habits in this category.</p>'}</div>`
}
function render(){ $('#date').textContent=new Date().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'});let v=$('#view');document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('selected',b.dataset.tab===tab));$('#notice').textContent=notice;$('#notice').hidden=!notice;$('#backupPrompt').hidden=!backupReminder()||tab==='settings';if(tab==='today'){v.innerHTML=dashboard()}else if(tab==='stats'){v.innerHTML=`<div class="row"><h2>Annual activity</h2><input id="year" type="number" min="1900" max="2100" value="${selectedYear}" style="width:100px"></div>`+state.habits.map(h=>card(h,true)).join('')}else if(tab==='mood'){v.innerHTML=`<div class="card"><h2>How are you feeling?</h2><div class="row">${['😞','🙁','😐','🙂','😄'].map((m,i)=>`<button data-mood="${i+1}" style="${state.mood[today()]===i+1?'background:#7964ae':''}">${m}</button>`).join('')}</div><h2>Recent mood</h2>${Object.entries(state.mood).sort().reverse().slice(0,30).map(([d,m])=>`<p class="row"><small>${esc(d)}</small>${['😞','🙁','😐','🙂','😄'][m-1]}</p>`).join('')}</div>`}else{v.innerHTML=`<div class="card"><div class="row"><h2>iCloud Drive</h2><span class="pill">Local-first</span></div><p>All habit and mood records are saved on this device. Share or download a JSON backup, then save it in your iCloud Drive.</p><p><button class="primary wide" id="shareBackup">☁ Share backup to iCloud</button></p><p><button id="backup">Download JSON</button> <button id="csv">Export CSV</button></p><small>Data last edited: ${esc(formatTime(state.updated))}<br>Last export requested: ${esc(formatTime(meta.lastExport))}<br>Last restore: ${esc(formatTime(meta.lastRestore))}</small><p class="muted">iCloud syncs saved files, not the app itself. Restore the latest file before editing on another device.</p><label for="restore">Restore from iCloud Drive (JSON)</label><input id="restore" type="file" accept=".json,application/json"><small>Restoring replaces local history; older backups trigger a warning. No automatic merge.</small>${hasRecovery()?'<p><button id="recover">Restore previous local copy</button></p>':''}</div><div class="card"><h2>Apple Shortcuts</h2><p>Create a share-sheet shortcut named Save My Habits that receives files and saves them to iCloud Drive / My Habits. Then select it from the Share backup button above.</p><p><small>Use Files or Finder to check your backup was saved. If sharing is unavailable, download the JSON and move it manually.</small></p></div><div class="card"><h2>Reminders</h2><label class="row">Weekly backup prompt <input id="backupReminder" type="checkbox" ${meta.reminder!==false?'checked':''}></label><p>Habit reminders work while the app is open. Use Apple Reminders for background alerts.</p></div>`}}
function openEditor(h){editId=h?.id||null;let f=$('#habitForm');let defaults=h||{name:'',icon:'✨',category:'Personal',type:'yes',period:'daily',target:1,unit:'',color:'#ac96df',reminder:''};for(let k of Object.keys(defaults))if(f.elements.namedItem(k))f.elements.namedItem(k).value=defaults[k];$('#editTitle').textContent=h?'Edit habit':'New habit';$('#editor').showModal()}
$('#add').onclick=()=>openEditor();$('#cancel').onclick=()=>$('#editor').close();$('#logCancel').onclick=()=>$('#logDialog').close();$('#habitForm').onsubmit=e=>{e.preventDefault();let data=Object.fromEntries(new FormData(e.target));data.target=Number(data.target);if(data.type==='yes'||data.type==='avoid')data.target=Math.max(1,Math.ceil(data.target));let h=state.habits.find(h=>h.id===editId);if(h)Object.assign(h,data);else state.habits.push({...data,id:uid(),created:today(),logs:{},pauses:[]});$('#editor').close();save()};
$('#logForm').onsubmit=e=>{e.preventDefault();let {h,d}=logContext,v=Number($('#amount').value);$('#logDialog').close();writeLog(state.habits.find(a=>a.id===h.id),d,v)};
function download(name,content,type){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
document.addEventListener('click',async e=>{let b=e.target.closest('button');if(!b)return;let x=b.dataset,h=state.habits.find(h=>h.id===(x.log||x.edit||x.pause||x.delete));if(x.tab){tab=x.tab;render()}if(x.month)moveMonth(Number(x.month));if(b.id==='todayDate')pickDate(today());if(x.category!==undefined){filter=x.category;render()}if(x.layout){habitLayout=x.layout==='detail'?'detail':'compact';setMeta({layout:habitLayout});render()}if(x.detail){habitLayout='detail';setMeta({layout:habitLayout});render();document.getElementById?.('habit-'+x.detail)?.scrollIntoView?.({block:'start',behavior:'smooth'})}if(x.edit)openEditor(h);if(x.log&&h&&canLog(h,x.day)){if(h.type==='number'){logContext={h,d:x.day};$('#logTitle').textContent=h.name+' · '+x.day;$('#amount').value=h.logs[x.day]||0;$('#logDialog').showModal()}else{writeLog(h,x.day,h.logs[x.day]?0:1)}}if(x.pause){if(active(h))h.pauses.push({start:today(),end:null});else {let p=h.pauses.find(p=>!p.end);if(p.start===today())h.pauses=h.pauses.filter(x=>x!==p);else p.end=shift(today(),-1);}save()}if(x.delete&&confirm('Delete this habit and all its history?')){state.habits=state.habits.filter(a=>a!==h);save()}if(x.mood){state.mood[today()]=Number(x.mood);save()}if(b.id==='shareBackup')await shareBackup();if(b.id==='backup'){download(backupName(),backupData(),'application/json');setMeta({lastExport:Date.now(),exportedRevision:state.updated});report('Backup download requested. Save it in iCloud Drive.')}if(b.id==='recover'){try{restoreSnapshot(validateBackup(JSON.parse(localStorage.getItem(recoveryKey))))}catch(err){report(err.message)}}if(b.id==='goBackup'){tab='settings';render()}if(b.id==='csv'){let q=v=>'"'+String(v).replace(/^[=+@-]/,m=>"'"+m).replaceAll('"','""')+'"';download('my-habits.csv','Habit,Category,Date,Amount\n'+state.habits.flatMap(h=>Object.entries(h.logs).map(([d,v])=>[h.name,h.category,d,v].map(q).join(','))).join('\n'),'text/csv')}});
document.addEventListener('change',async e=>{if(e.target.id==='logDate')pickDate(e.target.value);if(e.target.id==='filter'){filter=e.target.value;render()}if(e.target.id==='year'){selectedYear=Math.min(2100,Math.max(1900,Number(e.target.value)||2026));render()}if(e.target.id==='backupReminder'){setMeta({reminder:e.target.checked});render()}if(e.target.id==='restore'&&e.target.files[0]){try{const file=e.target.files[0];if(file.size>20*1024*1024)throw Error('Backup exceeds 20 MB.');restoreSnapshot(validateBackup(JSON.parse(await file.text())))}catch(err){report('Restore rejected: '+err.message)}finally{e.target.value=''}}});
let notified=new Set();setInterval(()=>{let now=new Date(),time=now.toTimeString().slice(0,5);for(let h of state.habits){let k=h.id+today();if(active(h)&&h.reminder&&time>=h.reminder&&total(h,today())<h.target&&!notified.has(k)){notified.add(k);alert('Habit reminder: '+h.name)}}},30000);
render();if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
window.addEventListener('storage',e=>{if(e.key===key&&e.newValue){try{state=validateBackup(JSON.parse(e.newValue));render()}catch{}}});
