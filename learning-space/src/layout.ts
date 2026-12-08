import {defaultLayout, type Context, type DashboardLayout} from './model';
import './layout.css';

const panels: Record<string, string> = {
  metrics: '.metrics', resume: '#return-card', timer: '#timer', tasks: '#tasks', charts: '#graphs',
};
const homeViews = ['today', 'plans', 'history', 'library', 'journal', 'settings'];
const names: Record<string, [string,string,string]> = {
  metrics: ['今日概览','Daily totals','今日の集計'], resume: ['从上次继续','Continue studying','前回の続き'],
  timer: ['计时器','Timer','タイマー'], tasks: ['任务','Tasks','タスク'], charts: ['图表','Charts','グラフ'],
  today: ['今天','Today','今日'], plans: ['学习计划','Plans','学習計画'], history: ['学习记录','History','学習履歴'],
  library: ['资料库','Library','ライブラリ'], journal: ['学习日记','Journal','学習日記'], settings: ['设置','Settings','設定'],
  comfortable: ['宽松','Comfortable','標準'], compact: ['紧凑','Compact','コンパクト'],
};

/** Call after the panel renderers, which own their contents and intrinsic visibility. */
export function applyLayout(main: HTMLElement, ctx: Context): void {
  const grid = main.querySelector<HTMLElement>(':scope > .board');
  const timer = grid?.querySelector<HTMLElement>(':scope > #timer');
  if (!grid || !timer) return;
  const {order, hidden, density} = ctx.state.layout;
  const nodes = order.flatMap(key => {
    const node = main.querySelector<HTMLElement>(panels[key]);
    if (!node) return [];
    node.toggleAttribute('data-layout-hidden', hidden.includes(key) && !(key === 'timer' && ctx.state.active));
    return [node];
  });
  // Reorder around the timer, never reparenting it or replacing its controls.
  const index = nodes.indexOf(timer);
  let anchor = timer;
  const focus = document.activeElement;
  for (let i = index - 1; i >= 0; i--) {
    if (anchor.previousElementSibling !== nodes[i]) grid.insertBefore(nodes[i], anchor);
    anchor = nodes[i];
  }
  anchor = timer;
  for (const node of nodes.slice(index + 1)) {
    if (anchor.nextElementSibling !== node) grid.insertBefore(node, anchor.nextSibling);
    anchor = node;
  }
  grid.dataset.layoutDensity = density;
  // A hidden return card between timer and tasks shouldn't split their row.
  const visible = nodes.filter(n => !n.hidden && !n.hasAttribute('data-layout-hidden'));
  const a = visible.indexOf(timer), b = visible.findIndex(n => n.id === 'tasks');
  grid.dataset.layoutPair = a < 0 || b < 0 || Math.abs(a-b) !== 1 ? 'none' : a < b ? 'timer-first' : 'tasks-first';
  if (focus instanceof HTMLElement && grid.contains(focus) && document.activeElement === document.body) focus.focus({preventScroll:true});
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Append after renderSettings(root, ctx). Only our own section may be replaced. */
export function renderLayoutSettings(root: HTMLElement, ctx: Context): void {
  const {layout, prefs} = ctx.state;
  const t = (zh:string,en:string,ja:string) => prefs.lang === 'zh' ? zh : prefs.lang === 'ja' ? ja : en;
  const name = (key:string) => t(...names[key]);
  const section = el('section'); section.className = 'ls-layout-settings'; section.dataset.noI18n = '';
  const title = t('首页布局','Dashboard layout','ダッシュボードの配置');
  section.setAttribute('aria-label',title); section.append(el('h2',title));
  const status = el('p'); status.setAttribute('role','status');
  // Store.change invokes the callback against the newest transaction, not necessarily ctx.state.
  async function save(control: HTMLElement, edit: (value: DashboardLayout)=>void) {
    const restoreFocus = control === document.activeElement;
    let failed = false;
    try { await ctx.mutate(s => edit(s.layout)); }
    catch { failed = true; }
    // A successful transaction can cause the shell to replace the whole settings form.
    if (section.isConnected) renderLayoutSettings(root, ctx);
    const current = root.querySelector<HTMLElement>(':scope > .ls-layout-settings');
    if (!current) return;
    const output = current.querySelector<HTMLElement>('[role=status]')!;
    output.textContent = failed ? t('未能保存，请重试。','Could not save. Try again.','保存できませんでした。もう一度お試しください。') : t('布局已保存。','Layout saved.','配置を保存しました。');
    if (restoreFocus && document.activeElement === document.body) {
      const next = current.querySelector<HTMLElement>(`[data-control="${control.dataset.control}"]`);
      // At an ordering boundary, focus the other move button in the same row.
      (next?.matches(':disabled') ? next.closest('li')?.querySelector<HTMLElement>('button:enabled') : next)?.focus({preventScroll:true});
    }
  }
  const list = el('ol'); list.className = 'ls-layout-order';
  section.append(el('p',t('勾选要显示的项目，上移或下移以调整顺序。','Check the sections to show. Use the buttons to change their order.','表示する項目にチェックを入れ、上下のボタンで並べ替えます。')),list);
  function checkbox(text:string, checked:boolean, id:string, change:(v:DashboardLayout,on:boolean)=>void) {
    const label = el('label'), input = el('input'); input.type = 'checkbox'; input.checked = checked; input.dataset.control = id;
    input.onchange = () => { const on = input.checked; void save(input, v=>change(v,on)); };
    label.append(input,text); return label;
  }
  for (const [index,key] of layout.order.entries()) {
    const row = el('li');
    row.append(checkbox(name(key), !layout.hidden.includes(key), 'show-'+key, (v,on)=>{
      v.hidden = v.hidden.filter(k=>k!==key); if (!on) v.hidden.push(key);
    }));
    for (const step of [-1,1]) {
      const up = step < 0, dir = up ? t('上移','Move up','上へ') : t('下移','Move down','下へ');
      const button = el('button',dir); button.type = 'button'; button.dataset.control = `${key}-${up?'up':'down'}`;
      button.setAttribute('aria-label',t(`${dir}${name(key)}`,`Move ${name(key)} ${up?'up':'down'}`,`${name(key)}を${dir}`));
      button.disabled = index+step < 0 || index+step >= layout.order.length;
      button.onclick = () => void save(button,v=>{
        const i = v.order.indexOf(key), j = i+step;
        if (i>=0 && j>=0 && j<v.order.length) [v.order[i],v.order[j]] = [v.order[j],v.order[i]];
      });
      row.append(button);
    }
    list.append(row);
  }
  section.append(el('p',t('学习计时开始后，即使暂停，计时器也会一直显示到本次结束。','The timer stays visible until the session ends, even when paused.','計測中と一時停止中は、セッションが終わるまでタイマーを表示します。')));
  const fields = el('div'); fields.className = 'ls-layout-fields';
  function select(key:'home'|'density', title:string, options:string[]) {
    const label = el('label',title), input = el('select'); input.dataset.control = key;
    for (const value of options) input.add(new Option(name(value),value));
    input.value = layout[key]; label.append(input); fields.append(label);
    input.onchange = () => { const value = input.value; void save(input,v=>{
      if (key==='home') v.home = value; else v.density = value==='compact'?'compact':'comfortable';
    }); };
  }
  select('density',t('间距','Spacing','表示間隔'),['comfortable','compact']);
  select('home',t('默认页面','Default view','最初に開くページ'),homeViews);
  const days = el('fieldset'), legend = el('legend',t('休息日','Rest days','休息日'));
  days.append(legend,el('p',t('休息日首次打开当天计划时，不会从模板添加任务。已生成的日期和已有任务不变。','Rest days skip template tasks when a day is first created. Existing days and tasks do not change.','休息日にその日の計画を初めて作るときは、テンプレートからタスクを追加しません。作成済みの日やタスクは変わりません。')));
  const weekdays = el('div'); weekdays.className = 'ls-layout-days';
  const dayName = new Intl.DateTimeFormat(prefs.lang,{weekday:'long',timeZone:'UTC'});
  for (let i=0;i<7;i++) {
    const day = (prefs.weekStart+i)%7; // 2023-01-01 was Sunday; schema uses Date.getDay().
    weekdays.append(checkbox(dayName.format(Date.UTC(2023,0,1+day)),layout.restDays.includes(day),'day-'+day,(v,on)=>{
      v.restDays = v.restDays.filter(d=>d!==day); if (on) v.restDays.push(day); v.restDays.sort((a,b)=>a-b);
    }));
  }
  days.append(weekdays);
  const reset = el('button',t('重置布局','Reset layout','配置をリセット')); reset.type = 'button'; reset.dataset.control = 'reset';
  reset.onclick = () => void save(reset,v=>Object.assign(v,defaultLayout()));
  section.append(fields,days,reset,status);
  const previous = root.querySelector(':scope > .ls-layout-settings');
  if (previous) previous.replaceWith(section); else root.append(section);
}
