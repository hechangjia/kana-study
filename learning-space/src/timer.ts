import { begin, elapsed, finish, pause, resume, type Context, type State, type Timer } from './model';
import {pendingRound,startRest,closeRound} from './pomodoro';
import './timer.css';
import {supportsFloatingTimer,toggleFloatingTimer,paintFloatingTimer,floatingIsOpen} from './floating-timer';
import { focusDisplay, paintFocusFace } from './focus-display';
import {continueFrom} from './rhythm';

const MIN = 60_000, AWAY = 4 * 60 * MIN;
const presets = [5, 15, 25, 30, 45, 60, 90];
type Mode = 'clock' | 'stopwatch' | 'countdown' | 'pomodoro';
let focusMinutes='25', breakMinutes='5', pendingId:string|undefined;
const words = {
  title: ['学习计时','Study timer','学習タイマー'], clock: ['时钟','Clock','時計'], stopwatch: ['正计时','Stopwatch','ストップウォッチ'], countdown: ['倒计时','Countdown','カウントダウン'],
  pomodoro:['番茄钟','Pomodoro','ポモドーロ'], studyMin:['专注分钟','Focus minutes','集中（分）'],restMin:['休息分钟','Break minutes','休憩（分）'],takeBreak:['开始休息','Start break','休憩する'],nextRound:['开始下一轮','Start next round','次のセットを開始'],endCycle:['结束本组','End cycle','セットを終了'],roundDone:['本轮已保存，可休息或继续','Round saved. Rest or continue.','記録しました。休憩または続行できます'],resting:['休息中 · 不计学习时长','On break · not study time','休憩中・学習時間に含みません'],restDone:['休息结束，准备好再开始','Break complete. Start when ready.','休憩終了。準備ができたら開始してください'],
  pip: ['悬浮计时器','Floating timer','フローティングタイマー'], pipDenied: ['浏览器未能打开小窗，原计时不受影响。','Floating timer unavailable. Your timer is unchanged.','小窓を開けません。計測には影響しません。'],
  focus: ['专注模式','Focus mode','集中モード'], close: ['退出专注','Exit focus','集中モードを閉じる'], full: ['全屏','Full screen','全画面'], exitFull: ['退出全屏','Exit full screen','全画面を解除'],
  start: ['开始','Start','開始'], pause: ['暂停','Pause','一時停止'], resume: ['继续','Resume','再開'], finish: ['结束并保存','Finish','終了して保存'], reset: ['重置','Reset','リセット'],
  free: ['自由学习','Free study','自由学習'], task: ['学习任务','Study task','学習タスク'], minutes: ['分钟','Minutes','分'], planned: ['使用计划时长','Use planned duration','予定時間を使う'],
  paused: ['已暂停','Paused','一時停止中'], running: ['计时中','Running','計測中'], ready: ['准备开始','Ready','開始前'], progress: ['学习进度','Study progress','学習の進捗'],
  completed: ['倒计时结束','Countdown complete','カウントダウン終了'], confirm: ['放弃本次计时？不会保存学习记录。','Discard this timer without saving a study record?','記録を保存せず、この計測を破棄しますか？'],
  review: ['离开时间较长，请核对这段学习时间。','You’ve been away for a while. Review this session before saving.','長時間経過しています。保存する前に学習時間を確認してください。'],
  keep: ['保留并继续','Keep and continue','時間を保持して続ける'], trim: ['修正并保存','Correct and save','修正して保存'], discard: ['放弃记录','Discard session','記録を破棄'],
  actual: ['输入实际学习分钟数（保留最早的学习时间段）：','Actual minutes studied (keeps the earliest recorded time):','実際の学習時間を分で入力してください（先頭から保持します）：'],
  invalid: ['请输入有效的分钟数。','Enter a valid duration in minutes.','有効な分数を入力してください。'], conflict: ['请先结束或重置当前计时。','Finish or reset the current timer first.','現在の計測を終了またはリセットしてください。'],
  add: ['增加 1 分钟','Add 1 minute','1分追加'], subtract: ['减少 1 分钟','Subtract 1 minute','1分短縮'],
  keys: ['空格：开始 / 暂停 · F：专注模式','Space: start / pause · F: focus mode','スペース：開始 / 一時停止 · F：集中モード'],
  failed: ['无法保存计时更改。请重试。','Timer change could not be saved. Try again.','計測の変更を保存できませんでした。もう一度お試しください。'],
  noFull: ['浏览器不支持全屏，仍可使用专注模式。','Full screen is unavailable. Focus mode is still open.','全画面は利用できません。集中モードは引き続き使用できます。'],
} as const;
type Word = keyof typeof words;
const tr = (ctx: Context, key: Word) => words[key][({zh:0,en:1,ja:2})[ctx.state.prefs.lang] ?? 0];
const nameOf = (ctx: Context, t: Timer) => !t.taskId && t.name === '自由学习' ? tr(ctx,'free') : t.name;
const modeOf = (t: Timer): Mode => t.restMinutes ? 'pomodoro' : t.limitMs === null ? 'stopwatch' : 'countdown';
function element<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') {
  const el = document.createElement(tag); if (cls) el.className = cls; if (text) el.textContent = text; return el;
}
function btn(text: string, click: () => void, key: string, primary = false) {
  const b = element('button',primary ? 'tm-primary' : '',text); b.type='button'; b.dataset.tmKey=key; b.onclick=click; return b;
}
function duration(ms: number, roundUp = false) {
  const sec = Math.max(0,(roundUp ? Math.ceil : Math.floor)(ms/1000));
  const parts = [Math.floor(sec/60)%60,sec%60]; if(sec>=3600) parts.unshift(Math.floor(sec/3600));
  return parts.map(n=>String(n).padStart(2,'0')).join(':');
}

// One dashboard per document. The panel can be reparented when the app replaces its
// root; the modal belongs to document.body, never to that replaceable subtree.
let current: Context, mode: Mode='clock', minutes='25', taskId='', activeId: string|undefined;
let panel: HTMLElement|undefined, panelKey='', dialog: HTMLDialogElement|undefined, focusKey='';
let notice='', reviewId: string|undefined, seenId: string|undefined, lastSeen=0;
let completing: string|undefined, audio: AudioContext|undefined;
const due = (t: Timer, now: number) => t.limitMs!==null && elapsed(t,now)>=t.limitMs;
// Capture the displayed transition, not just the ID: a different tab may have
// paused, resumed or extended the *same* session before our transaction runs.
const version = (t: Timer) => JSON.stringify([t.id,t.since,t.limitMs,t.intervals]);
function say(text: string) { notice=text; for(const host of [panel,dialog]) setText(host?.querySelector('.tm-status'),text); }
function setText(el: Element|null|undefined, text: string) { if(el && el.textContent!==text) el.textContent=text; }
function save(ctx: Context, change: (s: State)=>void) { void ctx.mutate(change).catch(()=>say(tr(ctx,'failed'))); }
function primeSound(ctx: Context) {
  if(!ctx.state.prefs.sound || typeof AudioContext==='undefined') return;
  try { audio??=new AudioContext(); if(audio.state==='suspended') void audio.resume().catch(()=>{}); } catch { /* optional device */ }
}
function announce(ctx: Context, title: string, sound: boolean, notify: boolean) {
  const text=tr(ctx,'completed'); say(`${text} · ${title}`);
  if(sound && typeof AudioContext!=='undefined') try {
    audio??=new AudioContext();
    if(audio.state==='running') chime(audio);
  } catch { /* Device may have disappeared. */ }
  if(notify && typeof Notification!=='undefined' && Notification.permission==='granted') try { new Notification(text,{body:title}); } catch { /* Platform may disallow desktop notifications. */ }
}
function chime(audio: AudioContext) {
    const osc=audio.createOscillator(), gain=audio.createGain(), at=audio.currentTime;
    osc.frequency.value=660; gain.gain.setValueAtTime(0.10,at); gain.gain.exponentialRampToValueAtTime(0.001,at+0.45);
    osc.connect(gain); gain.connect(audio.destination); osc.onended=()=>{osc.disconnect();gain.disconnect()}; osc.start(at);osc.stop(at+0.46);
}
function reconcile(ctx: Context, t: Timer) {
  if(completing===t.id) return;
  completing=t.id;
  let result: {title:string;sound:boolean;notify:boolean}|undefined;
  void ctx.mutate(s=>{
    const a=s.active, now=Date.now();
    if(!a || a.id!==t.id || !due(a,now)) return;
    if(finish(s,a.id,now)) result={title:nameOf(ctx,a),sound:s.prefs.sound,notify:s.prefs.notify};
  }).then(()=>{if(result) announce(ctx,result.title,result.sound,result.notify)})
    .catch(()=>say(tr(ctx,'failed'))).finally(()=>{if(completing===t.id) completing=undefined});
}
function start(ctx: Context, id: string|null, limit: number|null|'planned',rest?:number) {
  if(ctx.state.active) { say(tr(ctx,'conflict')); return; }
  const plan=ctx.state.prefs.planId, day=ctx.day;
  primeSound(ctx); say('');
  save(ctx,s=>{
    const task=id===null ? null : s.tasks.find(x=>x.id===id && x.planId===plan && x.day===day);
    if(s.active || s.prefs.planId!==plan || (id!==null && !task)) return;
    begin(s,id,limit==='planned' ? task!.minutes*MIN : limit,Date.now(),rest);
  });
}
export function restartSession(ctx:Context,id:string,limit:number|null){primeSound(ctx);save(ctx,s=>continueFrom(s,id,ctx.day,limit,Date.now()))}
export function startTask(ctx: Context,id: string,short=false): void {
  if(ctx.state.active?.taskId===id) {
    mode=modeOf(ctx.state.active); sync(ctx); if(ctx.state.active.since===null) act(ctx,ctx.state.active,'resume'); return;
  }
  start(ctx,id,short?5*MIN:'planned');
}
type Action = 'pause'|'resume'|'finish'|'reset'|'add'|'subtract'|'keep'|'trim'|'discard';
function act(ctx: Context,t: Timer,action: Action) {
  if(due(t,Date.now())) { reconcile(ctx,t); return; }
  const expected=version(t);
  if((action==='reset'||action==='discard') && !window.confirm(tr(ctx,'confirm'))) return;
  let corrected=0;
  if(action==='trim') {
    const max=elapsed(t,Date.now()), input=window.prompt(tr(ctx,'actual'),String(Math.floor(max/MIN)));
    if(input===null) return;
    corrected=Math.round(Number(input)*MIN);
    if(!Number.isSafeInteger(corrected)||corrected<=0||corrected>max) { say(tr(ctx,'invalid'));return; }
  }
  if(action==='resume'||action==='keep') primeSound(ctx);
  save(ctx,s=>{
    const a=s.active, now=Date.now();
    if(!a || version(a)!==expected || due(a,now)) return;
    switch(action) {
      case 'pause': pause(s,a.id,now);break;
      case 'resume': resume(s,a.id,now);break;
      case 'finish': finish(s,a.id,now);break;
      case 'reset': case 'discard': s.active=null;break;
      case 'add': case 'subtract': if(a.limitMs!==null) a.limitMs=Math.max(elapsed(a,now)+1000,a.limitMs+(action==='add'?MIN:-MIN));break;
      case 'keep': pause(s,a.id,now);resume(s,a.id,now);break;
      case 'trim': {
        pause(s,a.id,now); let left=corrected;
        a.intervals=a.intervals.flatMap(([from,to]):[number,number][]=>{const take=Math.min(left,to-from);left-=take;return take>0?[[from,from+take]]:[]});
        finish(s,a.id,now);break;
      }
    }
  });
}
function observe(ctx: Context,now: number) {
  const t=ctx.state.active;
  const pending=pendingRound(ctx.state);if(pending?.id!==pendingId){pendingId=pending?.id;if(pending)mode='pomodoro'}
  if(t?.id!==activeId) {
    activeId=t?.id; if(t) {mode=modeOf(t);taskId=t.taskId??'';if(t.restMinutes){focusMinutes=String(t.limitMs!/MIN);breakMinutes=String(t.restMinutes)}else if(t.limitMs!==null) minutes=String(Math.max(1,Math.ceil(t.limitMs/MIN)));notice='';}
    reviewId=undefined;
  }
  if(!t || t.limitMs!==null || t.since===null) { seenId=undefined; reviewId=undefined; return; }
  const stamp=`${t.id}/${t.since}`;
  if(stamp!==seenId) { seenId=stamp; lastSeen=t.since; reviewId=undefined; }
  if(now-lastSeen>=AWAY) reviewId=t.id;
  if(!document.hidden) lastSeen=now;
}
const chooseTasks = (ctx: Context) => ctx.state.tasks.filter(t=>t.planId===ctx.state.prefs.planId && t.day===ctx.day);
function chooseMode(next: Mode) { mode=next; sync(current); }
let display: ReturnType<typeof focusDisplay>|undefined;
function openFocus() {
  if(dialog) return;
  dialog=element('dialog','tm-focus'); dialog.dataset.noI18n=''; dialog.setAttribute('aria-label',tr(current,'focus')); document.body.append(dialog);
  const d=dialog; display=focusDisplay(d);
  d.onclose=()=>{
    display?.close();display=undefined;
    d.remove(); dialog=undefined; focusKey='';
    if(ownsFullscreen && document.fullscreenElement) void document.exitFullscreen().catch(()=>{});
    ownsFullscreen=false; panel?.querySelector<HTMLButtonElement>('[data-tm-key="focus"]')?.focus();
  };
  sync(current); d.showModal(); d.focus();
}
let ownsFullscreen=false;
async function toggleFullscreen() {
  try {
    if(document.fullscreenElement) await document.exitFullscreen();
    else {await document.documentElement.requestFullscreen();ownsFullscreen=true;}
  } catch { say(tr(current,'noFull')); }
}
function startSetup() {
  if(mode==='pomodoro'){
    if(pendingRound(current.state))return;
    const n=Number(focusMinutes),b=Number(breakMinutes);
    if(![n,b].every(v=>Number.isInteger(v)&&v>=1&&v<=1440)){say(tr(current,'invalid'));return}
    start(current,taskId||null,n*MIN,b);return;
  }
  const n=Number(minutes);
  if(mode==='countdown' && (!Number.isInteger(n)||n<1||n>1440)) {say(tr(current,'invalid'));panel?.querySelector<HTMLInputElement>('input')?.reportValidity();return;}
  start(current,taskId||null,mode==='countdown'?n*MIN:null);
}
function setup(ctx: Context,host: HTMLElement) {
  const tasks=chooseTasks(ctx), select=element('select'); select.dataset.tmKey='task';
  select.add(new Option(tr(ctx,'free'),'')); for(const t of tasks) select.add(new Option(t.name,t.id));
  select.value=taskId; select.onchange=()=>{taskId=select.value;sync(current)};
  const field=element('label','tm-field',tr(ctx,'task')); field.append(select);host.append(field);
  if(mode==='pomodoro'){
    const fields=element('div','tm-actions');for(const key of ['studyMin','restMin'] as const){const label=element('label','tm-field',tr(ctx,key)),input=element('input');input.type='number';input.min='1';input.max='1440';input.step='1';input.required=true;input.value=key==='studyMin'?focusMinutes:breakMinutes;input.dataset.tmKey=key;input.oninput=()=>{if(key==='studyMin')focusMinutes=input.value;else breakMinutes=input.value;paint(ctx,Date.now())};label.append(input);fields.append(label)}host.append(fields);
  }
  if(mode==='countdown') {
    const row=element('div','tm-presets');
    for(const n of presets) {
      const b=btn(String(n),()=>{minutes=String(n);sync(current)},`preset-${n}`); b.setAttribute('aria-label',`${n} ${tr(ctx,'minutes')}`); b.setAttribute('aria-pressed',String(n===Number(minutes)));row.append(b);
    }
    const custom=element('label','tm-field',tr(ctx,'minutes')),input=element('input');
    input.type='number';input.required=true; input.min='1';input.max='1440';input.step='1';input.value=minutes;input.dataset.tmKey='minutes';
    input.oninput=()=>{minutes=input.value; for(const b of row.querySelectorAll('button')) b.setAttribute('aria-pressed',String(Number(b.textContent)===Number(minutes)));paint(current,Date.now());};
    custom.append(input); const fields=element('div','tm-actions');fields.append(custom);
    const selected=tasks.find(t=>t.id===taskId);
    if(selected) fields.append(btn(`${tr(ctx,'planned')} · ${selected.minutes}`,()=>{minutes=String(selected.minutes);sync(current)},'planned'));
    host.append(row,fields);
  }
  host.append(btn(tr(ctx,'start'),startSetup,'start',true));
}
function actions(ctx: Context,t: Timer,host: HTMLElement,focus: boolean) {
  const row=element('div','tm-actions');
  const action=(key:Action,primary=false)=>btn(tr(ctx,key),()=>act(current,t,key),key,primary);
  if(reviewId===t.id) {
    host.append(element('p','tm-review',tr(ctx,'review')));
    row.append(action('keep',true),action('trim'),action('discard'));
  } else {
    const key=t.since===null?'resume':'pause';row.append(action(key,true),action('finish'));
    if(!focus) {
      row.append(action('reset'));
      if(t.limitMs!==null&&!t.restMinutes) for(const key of ['subtract','add'] as const) {
        const b=action(key);b.textContent=key==='add'?'+1':'−1'; b.setAttribute('aria-label',tr(ctx,key));b.title=tr(ctx,key);row.append(b);
      }
    }
  }
  host.append(row);
}
function draw(ctx: Context,host: HTMLElement,focus: boolean) {
  const t=ctx.state.active, clock=mode==='clock', body=element('div','tm-body');
  const header=element('div','tm-head'); header.append(element('h2','',tr(ctx,focus?'focus':'title')));
  if(focus) {
    if(document.fullscreenEnabled) header.append(btn(tr(ctx,document.fullscreenElement?'exitFull':'full'),()=>void toggleFullscreen(),'full'));
    header.append(btn(tr(ctx,'close'),()=>dialog?.close(),'close'));
  } else header.append(btn(tr(ctx,'focus'),openFocus,'focus'));
  if(supportsFloatingTimer())header.append(btn(tr(ctx,'pip'),()=>{void toggleFloatingTimer().then(()=>paint(current,Date.now())).catch(()=>say(tr(current,'pipDenied')))},'pip'));
  if(!focus) {
    const modes=element('div','tm-modes'); modes.setAttribute('role','group');modes.setAttribute('aria-label',tr(ctx,'title'));
    for(const m of ['clock','stopwatch','countdown','pomodoro'] as const) {
      const b=btn(tr(ctx,m),()=>chooseMode(m),m);b.setAttribute('aria-pressed',String(m===mode));b.disabled=!!t && m!=='clock' && m!==modeOf(t);modes.append(b);
    }
    body.append(modes);
  }
  if(t) body.append(element('p','tm-task',nameOf(ctx,t)));
  const face=element('div','tm-face');face.setAttribute('role','timer');face.setAttribute('aria-label',tr(ctx,mode));
  body.append(face,element('p','tm-caption'));
  if(!clock && t) {
    const planned=t.limitMs ?? ((ctx.state.tasks.find(x=>x.id===t.taskId)?.minutes??0)*MIN);
    if(planned>0) {const progress=element('progress','tm-progress');progress.max=planned;progress.setAttribute('aria-label',tr(ctx,'progress'));body.append(progress);}
  }
  const round=mode==='pomodoro'?pendingRound(ctx.state):undefined;
  if(round){const row=element('div','tm-actions');if(round.restAt===undefined)row.append(btn(tr(ctx,'takeBreak'),()=>save(current,s=>startRest(s,round.id,Date.now())),'takeBreak',true));row.append(btn(tr(ctx,'nextRound'),()=>{primeSound(current);save(current,s=>{const prior=pendingRound(s);if(prior?.id!==round.id||prior.planId!==s.prefs.planId)return;const id=s.tasks.find(t=>t.id===prior.taskId&&t.day===current.day)?.id??null;begin(s,id,prior.goalMs!,Date.now(),prior.restMinutes)})},'nextRound',round.restAt!==undefined),btn(tr(ctx,'endCycle'),()=>save(current,s=>closeRound(s,round.id)),'endCycle'));if(round.planId!==ctx.state.prefs.planId)row.querySelector<HTMLButtonElement>('[data-tm-key=nextRound]')!.disabled=true;body.append(row)}
  else if(t && (!clock||focus||reviewId===t.id)) actions(ctx,t,body,focus);
  else if(!clock) { if(focus) body.append(btn(tr(ctx,'start'),startSetup,'start',true));else setup(ctx,body); }
  if(!focus) body.append(element('p','tm-keys',tr(ctx,'keys')));
  const status=element('p','tm-status',notice);status.setAttribute('role','status'); body.append(status);
  const oldFocus=host.contains(document.activeElement) ? (document.activeElement as HTMLElement)?.dataset.tmKey : undefined;
  host.replaceChildren(header,body);
  if(focus && display) host.append(display.controls(ctx.state.prefs.lang));
  if(oldFocus) host.querySelector<HTMLElement>(`[data-tm-key="${CSS.escape(oldFocus)}"]:not(:disabled)`)?.focus();
  if(focus && dialog?.open && !dialog.contains(document.activeElement)) dialog.focus();
}
let dateFormat: Intl.DateTimeFormat|undefined, locale='';
function paint(ctx: Context,now: number) {
  const t=ctx.state.active, used=t?elapsed(t,now):0, date=new Date(now), clock=mode==='clock';
  if(locale!==ctx.state.prefs.lang || !dateFormat) {locale=ctx.state.prefs.lang;dateFormat=new Intl.DateTimeFormat(locale,{month:'long',day:'numeric',weekday:'long',year:'numeric'});}
  const h=date.getHours(),pad=(n:number)=>String(n).padStart(2,'0');
  const round=mode==='pomodoro'?pendingRound(ctx.state):undefined,restLeft=round?.restAt===undefined?null:Math.max(0,round.restAt+round.restMinutes!*MIN-now);
  const display=round?duration(restLeft??0,true):mode==='pomodoro'?duration(t?(t.limitMs??0)-used:(Number(focusMinutes)||0)*MIN,true):clock ? `${pad(ctx.state.prefs.clock12?(h%12||12):h)}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` : mode==='countdown' ? duration(t && t.limitMs!==null?t.limitMs-used:(Number(minutes)||0)*MIN,true) : duration(used);
  const caption=round?tr(ctx,restLeft===null?'roundDone':restLeft>0?'resting':'restDone'):clock ? `${ctx.state.prefs.clock12?(h<12?'AM · ':'PM · '):''}${dateFormat.format(date)}` : tr(ctx,t?(t.since===null?'paused':'running'):'ready');
  paintFloatingTimer(display,caption,tr(ctx,'pip'),ctx.state.prefs.lang);
  for(const host of [panel,dialog]) if(host?.isConnected) {
    const pip=host.querySelector('[data-tm-key=pip]'),pressed=String(floatingIsOpen());if(pip&&pip.getAttribute('aria-pressed')!==pressed)pip.setAttribute('aria-pressed',pressed);
    const face=host.querySelector<HTMLElement>('.tm-face');
    if(face && host===dialog) paintFocusFace(face,display);else setText(face,display);
    setText(host.querySelector('.tm-caption'),caption);
    const p=host.querySelector('progress');if(p && p.value!==Math.min(used,p.max)) p.value=used;
  }
}
function sync(ctx: Context) {
  current=ctx;const now=Date.now(), t=ctx.state.active;observe(ctx,now);
  const tasks=!t && mode!=='clock'?chooseTasks(ctx):[];
  if(!t && taskId && mode!=='clock' && !tasks.some(x=>x.id===taskId)) taskId='';
  const pending=pendingRound(ctx.state);const base=[pending?.id,pending?.restAt,ctx.state.prefs.planId,ctx.state.prefs.lang,mode,t&&version(t),t?.name,t?.taskId,reviewId,t?.taskId&&ctx.state.tasks.find(x=>x.id===t.taskId)?.minutes];
  const pk=JSON.stringify([...base,...(!t && mode!=='clock'?[taskId,tasks.map(x=>[x.id,x.name,x.minutes])]:[])]);
  if(panel && pk!==panelKey) {draw(ctx,panel,false);panelKey=pk;}
  if(!t && mode==='countdown') {
    const input=panel?.querySelector('input');if(input && input.value!==minutes) input.value=minutes;
    for(const b of panel?.querySelectorAll('button[data-tm-key^="preset-"]')??[]) {
      const pressed=String(Number(b.textContent)===Number(minutes));if(b.getAttribute('aria-pressed')!==pressed)b.setAttribute('aria-pressed',pressed);
    }
  }
  const fk=JSON.stringify([...base,!!document.fullscreenElement]);
  if(dialog && fk!==focusKey) {dialog.setAttribute('aria-label',tr(ctx,'focus'));draw(ctx,dialog,true);focusKey=fk;}
  paint(ctx,now);
}
function keydown(e: KeyboardEvent) {
  if(e.defaultPrevented||e.repeat||e.isComposing||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||(!panel?.isConnected&&!dialog?.open)) return;
  const el=e.target instanceof Element ? e.target : null;
  if(el?.closest('input,select,textarea,[contenteditable]:not([contenteditable="false"]),[role="textbox"]')||document.querySelector('dialog[open]:not(.tm-focus)')) return;
  if(e.key.toLowerCase()==='f') {e.preventDefault();if(dialog?.open) dialog.close();else openFocus();}
  if(e.code==='Space' && !el?.closest('button,a,summary,[role="button"]')) {
    const t=current.state.active;if(t && reviewId!==t.id) {e.preventDefault();act(current,t,t.since===null?'resume':'pause');}
    else if(!t && mode!=='clock') {e.preventDefault();startSetup();}
  }
}
export function renderTimer(root: HTMLElement,ctx: Context): void {
  if(!panel) {
    panel=element('section','tm-panel');panel.dataset.noI18n='';document.addEventListener('keydown',keydown);
    document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement) ownsFullscreen=false;if(dialog)sync(current)});
  }
  if(panel.parentElement!==root) root.replaceChildren(panel);
  sync(ctx);
}
// i18n owns render-time titles on every route. Capture its latest title on the
// next tick, and never restore over a title that another view already replaced.
let baseTitle='', borrowedTitle:string|undefined;
function updateTabTitle(ctx:Context,t:Timer|null,now:number){
  if(!t){
    if(borrowedTitle!==undefined && document.title===borrowedTitle) document.title=baseTitle;
    borrowedTitle=undefined;return;
  }
  if(document.title!==borrowedTitle)baseTitle=document.title;
  const used=elapsed(t,now), time=t.limitMs===null?duration(used):duration(t.limitMs-used,true);
  borrowedTitle=`${time} · ${tr(ctx,t.since===null?'paused':'running')} · ${baseTitle}`;
  if(document.title!==borrowedTitle)document.title=borrowedTitle;
}
export function tickTimer(ctx: Context): void {
  const contextChanged=current!==ctx; current=ctx; const t=ctx.state.active, now=Date.now();
  updateTabTitle(ctx,t,now);
  if(t && due(t,now)) reconcile(ctx,t);
  const oldReview=reviewId,oldId=activeId; observe(ctx,now);
  if(contextChanged || oldReview!==reviewId || oldId!==activeId) sync(ctx);else paint(ctx,now);
}
