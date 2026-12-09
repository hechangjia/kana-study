import type { Preferences } from './model';

type Lang = Preferences['lang'];
const choices = {face:['minimal','flip'], size:['small','medium','large'], background:['theme','night']} as const;
type Field = keyof typeof choices;
type Display = {[K in Field]: (typeof choices)[K][number]};
const defaults: Display = {face:'minimal', size:'medium', background:'theme'};
const storageKey = 'learning-space.focus.display.v1';
const labels = {
  face:['钟面','Clock face','文字盤'], size:['大小','Size','サイズ'], background:['背景','Background','背景'],
  minimal:['极简','Minimal','シンプル'], flip:['翻页','Flip','フリップ'],
  small:['小','Small','小'], medium:['中','Medium','中'], large:['大','Large','大'],
  theme:['跟随主题','Match theme','テーマに合わせる'], night:['夜色','Night','ナイト'],
  awake:['保持屏幕常亮','Keep screen awake','画面をオンに保つ'],
  denied:['当前无法保持屏幕常亮。','Screen wake lock is unavailable.','画面をオンに保てません。'],
} as const;
const text=(lang:Lang,key:keyof typeof labels)=>labels[key][{zh:0,en:1,ja:2}[lang]];

function valid<K extends Field>(key:K,value:unknown): value is Display[K] {
  return typeof value==='string' && (choices[key] as readonly string[]).includes(value);
}
function read():Display {
  try {
    const saved=JSON.parse(localStorage.getItem(storageKey)??'null');
    return {face:valid('face',saved?.face)?saved.face:defaults.face,
      size:valid('size',saved?.size)?saved.size:defaults.size,
      background:valid('background',saved?.background)?saved.background:defaults.background};
  } catch { return {...defaults}; }
}
// Kept in memory as well: blocked storage must not disable or reset the controls.
let display:Display|undefined;
window.addEventListener('storage',e=>{if(display && (e.key===storageKey || e.key===null))Object.assign(display,read())});

/** Each instance owns exactly one dialog's controls, idle timeout and wake request. */
export function focusDisplay(dialog:HTMLDialogElement) {
  const prefs=display??=read();
  const controls=document.createElement('div');controls.className='tm-display-settings';
  const events=new AbortController();const options={signal:events.signal};
  let timeout=0, keyboard=false, lang:Lang='zh';
  function reveal(){
    dialog.classList.remove('tm-idle');clearTimeout(timeout);
    timeout=window.setTimeout(()=>{
      if(!keyboard || document.activeElement===dialog || !dialog.contains(document.activeElement)) dialog.classList.add('tm-idle');
    },4000);
  }
  for(const event of ['pointermove','pointerdown']) dialog.addEventListener(event,()=>{keyboard=false;reveal()},options);
  dialog.addEventListener('keydown',()=>{keyboard=true;reveal()},options);
  dialog.addEventListener('focusin',reveal,options);
  function apply(){Object.assign(dialog.dataset,prefs)}
  apply();reveal();

  let lock:WakeLockSentinel|undefined, pending=false;
  const wake=document.createElement('button');wake.type='button';wake.dataset.tmKey='wake';
  const available=window.isSecureContext && typeof navigator.wakeLock?.request==='function';
  function wakeState(){wake.disabled=pending;wake.setAttribute('aria-pressed',String(!!lock))}
  const status=document.createElement('span');status.setAttribute('role','status');
  let denied=false;
  wake.onclick=async()=>{
    pending=true;denied=false;status.textContent='';wakeState();
    try {
      if(lock){await lock.release();lock=undefined;}
      else {
        const acquired=await navigator.wakeLock.request('screen');
        if(events.signal.aborted || !dialog.open){await acquired.release();return;}
        if(!acquired.released){lock=acquired;acquired.addEventListener('release',()=>{
          if(lock===acquired){lock=undefined;wakeState()}
        },{once:true});}
      }
    } catch {denied=true;status.textContent=text(lang,'denied')}
    finally {pending=false;wakeState()}
  };
  wakeState();
  const selects=(Object.keys(choices) as Field[]).map(key=>{
    const label=document.createElement('label'),caption=document.createElement('span'),select=document.createElement('select');
    caption.id=`tm-display-${key}`;select.setAttribute('aria-labelledby',caption.id);
    label.append(caption,select);controls.append(label);select.dataset.tmKey=`display-${key}`;
    for(const value of choices[key]) select.add(new Option('',value));select.value=prefs[key];
    select.onchange=()=>{
      if(!valid(key,select.value))return;
      Object.assign(prefs,{[key]:select.value});apply();
      const face=dialog.querySelector<HTMLElement>('.tm-face');
      if(key==='face' && face?.dataset.time) paintFocusFace(face,face.dataset.time);
      try {localStorage.setItem(storageKey,JSON.stringify(prefs))} catch { /* memory-only */ }
    };
    return {key,caption,select};
  });
  // Refresh both the live controls and the in-memory fallback after another tab writes.
  const syncDisplay=()=>{
    Object.assign(prefs,read()); apply();
    for(const {key,select} of selects) select.value=prefs[key];
    const face=dialog.querySelector<HTMLElement>('.tm-face');
    if(face?.dataset.time) paintFocusFace(face,face.dataset.time);
  };
  const changed=(e:StorageEvent)=>{if(e.key===storageKey || e.key===null)syncDisplay()};
  window.addEventListener('storage',changed,options);
  if(available) controls.append(wake,status);
  return {
    controls(next:Lang){
      lang=next;
      for(const {key,caption,select} of selects){
        caption.textContent=text(lang,key);
        Array.from(select.options).forEach((option,i)=>option.text=text(lang,choices[key][i]));
      }
      wake.textContent=text(lang,'awake');status.textContent=denied?text(lang,'denied'):'';
      return controls;
    },
    close(){events.abort();clearTimeout(timeout);if(lock)void lock.release().catch(()=>{});},
  };
}

// The base text is the only accessible value. The three clipped leaves are visual copies.
function flipTile(pair:string, previous?:string){
  const tile=document.createElement('span');tile.className='tm-flip-tile';tile.textContent=pair;
  if(previous===undefined || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches)return tile;
  for(const [side,value] of [['back',previous],['upper',previous],['lower',pair]]){
    const leaf=document.createElement('span');leaf.className='tm-flip-leaf tm-flip-'+side;
    leaf.dataset.value=value;leaf.setAttribute('aria-hidden','true');tile.append(leaf);
    if(side==='lower'){
      const settle=()=>tile.replaceChildren(pair);
      leaf.addEventListener('animationend',settle,{once:true});leaf.addEventListener('animationcancel',settle,{once:true});
    }
  }
  return tile;
}
/** Only changed pairs get a new tile and a two-stage hinge animation. */
export function paintFocusFace(face:HTMLElement, value:string) {
  const style=display?.face??'minimal';
  if(face.dataset.style===style && face.dataset.time===value)return;
  const sameFace=face.dataset.style===style;face.dataset.style=style;face.dataset.time=value;
  if(style==='minimal'){face.textContent=value;return;}
  const parts=value.split(':');
  if(!sameFace || face.childElementCount!==parts.length*2-1){
    face.replaceChildren();parts.forEach((pair,i)=>{
      if(i){const colon=document.createElement('span');colon.textContent=':';face.append(colon)}
      face.append(flipTile(pair));
    });return;
  }
  parts.forEach((pair,i)=>{
    const old=face.children[i*2];if(old.textContent===pair)return;
    old.replaceWith(flipTile(pair,old.textContent??''));
  });
}
