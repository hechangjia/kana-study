import type {Context, JournalEntry, State} from './model';
import './journal.css';
import {noteBridge} from './note-bridge';
import {journalFile} from './note-format';

type Entry = JournalEntry;
type Mode = 'clean' | 'pending' | 'recovered' | 'conflict' | 'failed' | 'invalid';
const words = {
 en: {date:'Entry date', prev:'Previous day',next:'Next day',today:'Today',body:'Journal entry',tags:'Tags', tagHint:'Separate tags with commas.',preview:'Preview',empty:'Your preview will appear here.',search:'Search entries',archive:'Entries',none:'No matching entries.',download:'Export .md',clean:'Saved',pending:'Saving…',recovered:'Draft recovered. Review before saving.',conflict:'This day changed in another tab. Your draft is still in the editor.',failed:'Could not save. Your draft is still in the editor.',invalid:'Use up to 40 tags, at most 100 characters each.',unsafe:'Tab recovery is unavailable. Keep this page open or export your draft.',remote:'Saved version',blank:'No entry',mine:'Save my draft',theirs:'Use saved version',draft:'Draft'},
 zh: {date:'记录日期',prev:'前一天',next:'后一天',today:'今天',body:'学习记录',tags:'标签',tagHint:'多个标签请用逗号分隔。',preview:'预览',empty:'在上方写下内容，即可在这里预览。',search:'搜索记录',archive:'往日记录',none:'没有匹配的记录。',download:'导出 .md',clean:'已保存',pending:'正在保存…',recovered:'已找回草稿，请确认后再保存。',conflict:'其他标签页更改了这一天的记录。你的草稿仍在编辑框中。',failed:'保存失败。你的草稿仍在编辑框中。',invalid:'最多 40 个标签，每个不超过 100 个字符。',unsafe:'当前标签页无法备份草稿。请勿关闭页面，或先导出草稿。',remote:'已保存的版本',blank:'暂无记录',mine:'保存我的草稿',theirs:'使用已保存版本',draft:'草稿'},
 ja: {date:'記録日',prev:'前の日',next:'次の日',today:'今日',body:'学習の記録',tags:'タグ',tagHint:'タグはカンマで区切ってください。',preview:'プレビュー',empty:'書いた内容がここに表示されます。',search:'記録を検索',archive:'過去の記録',none:'該当する記録はありません。',download:'.md を書き出す',clean:'保存済み',pending:'保存中…',recovered:'下書きを復元しました。内容を確認して保存してください。',conflict:'別のタブでこの日の記録が変更されました。編集中の下書きは残っています。',failed:'保存できませんでした。編集中の下書きは残っています。',invalid:'タグは40件まで、1件につき100文字以内です。',unsafe:'このタブでは下書きを保管できません。閉じる前に書き出してください。',remote:'保存済みの内容',blank:'記録なし',mine:'下書きを保存',theirs:'保存済みの内容を使う',draft:'下書き'},
};
type Key = keyof typeof words.en;
const el = <K extends keyof HTMLElementTagNameMap>(tag:K, text?:string) => {
 const node=document.createElement(tag); if(text!==undefined) node.textContent=text; return node;
};
const tagsOf=(raw:string)=>[...new Set(raw.split(/[,，、\n]/u).map(s=>s.trim()).filter(Boolean))];
const same=(a:Entry|null,b:Entry|null)=>a===b || (!!a && !!b && a.day===b.day && a.body===b.body && a.tags.length===b.tags.length && a.tags.every((t,i)=>t===b.tags[i]));
const entry=(state:State,day:string)=>state.journal.find(e=>e.day===day)??null;
const validDay=(s:string)=>/^\d{4}-\d\d-\d\d$/.test(s)&&s>='0001-01-01'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().startsWith(s+'T');
const draftPrefix='learning-space.journal.draft.';
const selectedKey='learning-space.journal.selected';
type Draft={base:Entry|null;body:string;raw:string;id:string};
function readDraft(day:string):Draft|null {
 try {
  const d=JSON.parse(sessionStorage.getItem(draftPrefix+day)??'null');
  if(d && typeof d.id==='string' && typeof d.body==='string' && typeof d.raw==='string' && (d.base===null || (d.base?.day===day && typeof d.base.body==='string' && Array.isArray(d.base.tags) && d.base.tags.every((s:unknown)=>typeof s==='string')))) return d;
 } catch { /* Storage may be disabled. Editing and database saves still work. */ }
 return null;
}
function toEntry(day:string,body:string,raw:string):Entry|null {
 const tags=tagsOf(raw);return body || tags.length ? {day,body,tags} : null;
}

// Parse only our small grammar. Unrecognised syntax (including HTML) is ordinary text.
function inline(parent:HTMLElement,line:string){
 const tokens=/`([^`\n]+)`|\*\*([^*\n]+)\*\*|\[([^\[\]\n]{1,500})\]\((https?:\/\/[^\s()<>\\]{1,4000})\)/giu;
 let at=0;
 for(const m of line.matchAll(tokens)){
  parent.append(line.slice(at,m.index));at=m.index!+m[0].length;
  if(m[1])parent.append(el('code',m[1]));else if(m[2])parent.append(el('strong',m[2]));else {
   let url:URL|undefined;try{url=new URL(m[4])}catch{/* literal fallback */}
   if(url && ['https:','http:'].includes(url.protocol) && !url.username && !url.password){const a=el('a',m[3]);a.href=url.href;a.rel='noopener noreferrer';parent.append(a)}else parent.append(m[0]);
  }
 }
 parent.append(line.slice(at));
}
function markdown(host:HTMLElement,body:string,empty:string){
 const frag=document.createDocumentFragment();let list:HTMLUListElement|undefined;
 for(const line of body.split(/\r?\n/)){
  const bullet=/^[-*] (.*)$/.exec(line);
  if(bullet){if(!list){list=el('ul');frag.append(list)}const li=el('li');inline(li,bullet[1]);list.append(li);continue}
  list=undefined;if(!line.trim())continue;
  const heading=/^(#{1,3}) (.*)$/.exec(line), block=el(heading?(['h3','h4','h5'] as const)[heading[1].length-1]:'p');inline(block,heading?heading[2]:line);frag.append(block);
 }
 if(!frag.childNodes.length)frag.append(el('p',empty));host.replaceChildren(frag);
}

function createJournal(root:HTMLElement,initial:Context){
 let ctx=initial, day=ctx.day, latest:Entry|null=null, draft:Draft|null=null, mode:Mode='clean', storageFailed=false;
 let timer:number|undefined, saving:Promise<void>|undefined, disposed=false;
 const tr=(k:Key)=>words[ctx.state.prefs.lang][k];
 const frame=el('div');frame.className='journal';frame.dataset.noI18n='';
 const texts:[HTMLElement,Key][]=[];
 const caption=(node:HTMLElement,k:Key)=>{texts.push([node,k]);return node};
 const button=(key:Key,fn:()=>void)=>{const b=el('button');b.type='button';caption(b,key);b.onclick=fn;return b};
 const label=(key:Key,input:HTMLElement)=>{const l=el('label');l.append(caption(el('span'),key),input);return l};
 const picker=el('input');picker.type='date';picker.min='0001-01-01';picker.max='9999-12-31';
 const toolbar=el('div');toolbar.className='journal-tools';
 const move=(n:number)=>{const d=new Date(day);d.setUTCDate(d.getUTCDate()+n);void select(d.toISOString().slice(0,10))};
 toolbar.append(label('date',picker),button('prev',()=>move(-1)),button('next',()=>move(1)),button('today',()=>void select(ctx.day)));
 picker.onchange=()=>void select(picker.value);
 const editor=el('textarea'), tags=el('input');editor.rows=9;
 const status=el('p');status.setAttribute('role','status');const warning=el('p');warning.setAttribute('role','alert');
 const recovery=el('section'), savedText=el('pre'), savedTags=el('p');recovery.className='journal-recovery';
 const mine=button('mine',()=>{if(!draft)return;draft={...draft,base:latest,id:crypto.randomUUID()};remember();setMode('pending');void flush()});
 const theirs=button('theirs',()=>{forget();showSaved();draw()});
 recovery.append(caption(el('h3'),'remote'),savedText,savedTags,mine,theirs);
 const preview=el('div');preview.className='journal-preview';const md=()=>markdown(preview,editor.value,tr('empty'));
 const download=button('download',()=>{const tags=tagsOf(tagInput.value);const blob=new Blob([journalFile({day,body:editor.value,tags})],{type:'text/markdown;charset=utf-8'});const url=URL.createObjectURL(blob);const a=el('a');a.href=url;a.download=`journal-${day}.md`;a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000)});
 const tagInput=tags;
 const write=el('section');write.className='journal-write';write.append(toolbar,label('body',editor),label('tags',tags),caption(el('small'),'tagHint'),status,warning,recovery,download,caption(el('h2'),'preview'),preview);
 const currentNote=()=>({day,body:editor.value,tags:tagsOf(tags.value)});
 write.append(noteBridge(currentNote,(note,prior)=>{if(disposed||!same(prior,currentNote())||mode==='conflict')throw Error('日记已更改，请重新选择文件。');editor.value=note.body;tags.value=note.tags.join(', ');changed();void flush()}));
 const archive=el('aside'),search=el('input'),results=el('div');search.type='search';results.className='journal-results';archive.append(caption(el('h2'),'archive'),label('search',search),results);frame.append(write,archive);root.replaceChildren(frame);
 function drawList(){
  const days=new Set(ctx.state.journal.map(e=>e.day));if(draft)days.add(day);
  try{for(let i=0;i<sessionStorage.length;i++){const k=sessionStorage.key(i);if(k?.startsWith(draftPrefix)&&validDay(k.slice(draftPrefix.length)))days.add(k.slice(draftPrefix.length))}}catch{/* unavailable */}
  const frag=document.createDocumentFragment(),q=search.value.trim().toLowerCase();
  for(const key of [...days].sort().reverse()){
   const d=key===day?draft:readDraft(key),saved=entry(ctx.state,key),body=d?.body??saved?.body??'',tags=d?tagsOf(d.raw):saved?.tags??[];
   if(![key,body,...tags].some(s=>s.toLowerCase().includes(q)))continue;
   const b=el('button');b.type='button';b.onclick=()=>void select(key);if(key===day)b.setAttribute('aria-current','date');b.append(el('strong',key),el('span',[d?tr('draft'):'',body.trim().split('\n',1)[0].slice(0,75),...tags.map(t=>'#'+t)].filter(Boolean).join(' · ')));frag.append(b);
  }
  if(!frag.childNodes.length)frag.append(el('p',tr('none')));results.replaceChildren(frag);
 }
 search.oninput=drawList;
 function setMode(next:Mode){mode=next;status.textContent=tr(mode);warning.hidden=!storageFailed;warning.textContent=storageFailed?tr('unsafe'):'';
  recovery.hidden=!['conflict','recovered','failed','invalid'].includes(mode);mine.disabled=mode==='invalid';
  if(!recovery.hidden){savedText.textContent=latest?.body||tr('blank');savedTags.textContent=latest?.tags.join(' · ')??''}
 }
 function draw(){for(const [node,k] of texts)node.textContent=tr(k);picker.value=day;setMode(mode);md();drawList()}
 function remember(){if(!draft)return;try{sessionStorage.setItem(draftPrefix+day,JSON.stringify(draft));storageFailed=false}catch{storageFailed=true}}
 function forget(){if(draft){try{if(readDraft(day)?.id===draft.id)sessionStorage.removeItem(draftPrefix+day)}catch{/* blocked */}}draft=null;storageFailed=false}
 function showSaved(){editor.value=latest?.body??'';tags.value=latest?.tags.join(', ')??'';setMode('clean')}
 function load(key:string){day=key;latest=entry(ctx.state,key);draft=readDraft(key);storageFailed=false;
  if(draft && same(toEntry(key,draft.body,draft.raw),latest))forget();
  if(draft){editor.value=draft.body;tags.value=draft.raw;setMode(same(draft.base,latest)?'recovered':'conflict')}else showSaved();
  try{sessionStorage.setItem(selectedKey,key)}catch{/* selection is optional */}draw();
 }
 async function select(key:string){if(!validDay(key)||key===day){picker.value=day;return}await flush();if(!disposed && !(storageFailed&&draft))load(key);else picker.value=day}
 function changed(){const wasBlocked=mode!=='clean'&&mode!=='pending';draft={base:draft?draft.base:latest,body:editor.value,raw:tags.value,id:crypto.randomUUID()};remember();md();clearTimeout(timer);
  if(wasBlocked){setMode(mode==='invalid'?'recovered':mode);return}setMode('pending');timer=window.setTimeout(()=>void flush(),450);
 }
 async function drain(){while(draft && mode==='pending'){
  const snapshot=draft,target=toEntry(day,snapshot.body,snapshot.raw);
  if(target && (target.tags.length>40||target.tags.some(t=>t.length>100))){setMode('invalid');return}
  let conflict=false,observed:Entry|null=null;
  try{await ctx.mutate(s=>{
   const current=entry(s,day);observed=current;
   if(same(current,target))return;
   if(!same(current,snapshot.base)){conflict=true;return}
   const index=s.journal.findIndex(j=>j.day===day);
   if(index<0){if(target)s.journal.push(target)}else if(target)s.journal[index]=target;else s.journal.splice(index,1);
  })}catch{setMode('failed');return}
  if(conflict){latest=observed;setMode('conflict');return}
  latest=target;
  if(draft===snapshot){forget();setMode('clean');if(!disposed)drawList();return}
  // A keystroke arrived after the transaction started. Only its base advances.
  if(draft){draft={...draft,base:target};remember()}
 }}
 function flush():Promise<void>{clearTimeout(timer);if(saving)return saving;if(!draft||mode!=='pending')return Promise.resolve();saving=drain().finally(()=>{saving=undefined});return saving}
 editor.oninput=tags.oninput=changed;editor.onblur=tags.onblur=()=>void flush();
 const onHide=()=>{if(document.hidden)void flush()};const onPageHide=()=>void flush();document.addEventListener('visibilitychange',onHide);window.addEventListener('pagehide',onPageHide);
 let selected=day;try{const k=sessionStorage.getItem(selectedKey);if(k&&validDay(k))selected=k}catch{/* optional */}load(selected);
 return {
  update(next:Context){const languageChanged=ctx.state.prefs.lang!==next.state.prefs.lang;ctx=next;const current=entry(ctx.state,day);
   if(!same(current,latest)){latest=current;if(!draft)showSaved();else if(!saving&&!same(current,draft.base)){clearTimeout(timer);setMode('conflict')}}
   if(languageChanged)draw();else{setMode(mode);if(!draft)md();drawList()}
  },
  dispose(){disposed=true;document.removeEventListener('visibilitychange',onHide);window.removeEventListener('pagehide',onPageHide);return flush()}
 };
}
const mounted=new WeakMap<HTMLElement,ReturnType<typeof createJournal>>();
export function renderJournal(root:HTMLElement,ctx:Context):void{const current=mounted.get(root);if(current)current.update(ctx);else mounted.set(root,createJournal(root,ctx))}
export function disposeJournal(root:HTMLElement):Promise<void>{const current=mounted.get(root);mounted.delete(root);return current?.dispose()??Promise.resolve()}
