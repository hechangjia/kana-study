import type { Context, State, Task, Template } from './model';
import './tasks.css';

type Text = (en: string, zh: string, ja: string) => string;
const words =
  (ctx: Context): Text =>
  (en, zh, ja) =>
    ({ en, zh, ja })[ctx.state.prefs.lang] ?? en;
const uid = () => crypto.randomUUID();
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}
function button(label: string, click: () => void, cls = '') {
  const b = el('button', cls, label);
  b.type = 'button';
  b.addEventListener('click', click);
  return b;
}
function input(type: string, value = '') {
  const i = el('input');
  i.type = type;
  i.value = value;
  return i;
}
function nameInput(value = '') {
  const i = input('text', value);
  i.required = true;
  return i;
}
function field(label: string, control: HTMLElement) {
  const l = el('label', 'lt-field');
  l.append(el('span', '', label), control);
  return l;
}
function options(rows: { id: string; name: string }[], selected?: string) {
  const select = el('select');
  select.required = true;
  for (const row of rows) {
    const o = el('option', '', row.name);
    o.value = row.id;
    select.append(o);
  }
  if (selected !== undefined) select.value = selected;
  return select;
}
function tagged(b: HTMLElement, label: string) {
  b.setAttribute('aria-label', label);
  b.title = label;
  return b;
}
function required(value: string, w: Text) {
  if (!value.trim()) throw Error(w('Enter a name.', '请输入名称。', '名前を入力してください。'));
  return value.trim();
}
function existing<T>(row: T | undefined, w: Text): T {
  if (!row)
    throw Error(
      w(
        'This item has changed. Reopen it and try again.',
        '数据已变更，请重新打开后再试。',
        '内容が変更されました。開き直してください。',
      ),
    );
  return row;
}
function notify(e: unknown) {
  window.alert(e instanceof Error ? e.message : String(e));
}
function write(ctx: Context, fn: (s: State) => void) {
  void ctx.mutate(fn).catch(notify);
}
function section(title: string, action?: HTMLElement, level: 'h2' | 'h3' = 'h2') {
  const h = el('header', 'lt-heading');
  h.append(el(level, '', title));
  if (action) h.append(action);
  return h;
}
function blank(text: string) {
  return el('p', 'lt-empty', text);
}
function catMark(cat: State['categories'][number] | undefined) {
  const dot = el('i', 'lt-dot');
  if (cat) dot.style.backgroundColor = cat.color;
  dot.setAttribute('aria-hidden', 'true');
  return dot;
}
function panel(root: HTMLElement, name: string) {
  const p = el('section', 'lt-module ' + name);
  p.dataset.noI18n = '';
  root.replaceChildren(p);
  return p;
}
// Locate the same control after the shell swaps rows. Never steal focus from another panel.
function rememberFocus(host: HTMLElement) {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !host.contains(active)) return () => {};
  const scope = active.closest<HTMLElement>('[data-id]') ?? host;
  const selector = 'button,input,select,summary';
  const peers = (target: HTMLElement) =>
    Array.from(target.querySelectorAll<HTMLElement>(selector)).filter(
      (x) => x.tagName === active.tagName && (x.tagName !== 'BUTTON' || x.textContent === active.textContent),
    );
  const index = peers(scope).indexOf(active),
    id = scope.dataset.id;
  return () => {
    if (!host.isConnected || (document.activeElement !== document.body && document.activeElement !== active))
      return;
    const place = id
      ? Array.from(host.querySelectorAll<HTMLElement>('[data-id]')).find((x) => x.dataset.id === id)
      : host;
    const wanted = place && peers(place)[index];
    const next =
      wanted && !wanted.matches(':disabled')
        ? wanted
        : host.querySelector<HTMLElement>('input:not(:disabled),select:not(:disabled),button:not(:disabled)');
    next?.focus({ preventScroll: true });
  };
}
function modal(
  ctx: Context,
  title: string,
  fields: HTMLElement[],
  submit: string,
  save: () => Promise<void>,
) {
  const host = document.activeElement?.closest('.lt-module')?.parentElement,
    restore = host ? rememberFocus(host) : () => {};
  const w = words(ctx),
    d = el('dialog', 'lt-module lt-dialog'),
    f = el('form', 'lt-form');
  const h = el('h2', '', title);
  h.id = uid();
  d.setAttribute('aria-labelledby', h.id);
  const error = el('p', 'lt-error');
  error.setAttribute('role', 'alert');
  const cancel = button(w('Cancel', '取消', 'キャンセル'), () => d.close());
  const ok = el('button', 'lt-primary', submit);
  ok.type = 'submit';
  const footer = el('footer', 'lt-actions');
  footer.append(cancel, ok);
  f.append(h, ...fields, error, footer);
  d.append(f);
  d.dataset.noI18n = '';
  document.body.append(d);
  d.addEventListener(
    'close',
    () => {
      d.remove();
      restore();
    },
    { once: true },
  );
  d.showModal();
  let busy = false;
  f.onsubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    busy = true;
    ok.disabled = cancel.disabled = true;
    try {
      await save();
      d.close();
    } catch (err) {
      error.textContent = err instanceof Error ? err.message : String(err);
    } finally {
      busy = false;
      ok.disabled = cancel.disabled = false;
    }
  };
  d.oncancel = (e) => {
    if (busy) e.preventDefault();
  };
  return d;
}
function confirmRemove(ctx: Context, name: string, fn: (s: State) => void) {
  const w = words(ctx);
  modal(
    ctx,
    w('Delete', '删除', '削除') + ' “' + name + '”?',
    [el('p', '', w('This cannot be undone.', '删除后无法撤销。', 'この操作は取り消せません。'))],
    w('Delete', '删除', '削除'),
    () => ctx.mutate(fn),
  );
}
function tomorrow(day: string) {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
function dayTasks(s: State, p: string, d: string) {
  return s.tasks.filter((t) => t.planId === p && t.day === d);
}
function reorder(s: State, p: string, d: string, id: string, target: string, after: boolean) {
  const rows = dayTasks(s, p, d);
  if (id === target) return;
  const from = rows.findIndex((t) => t.id === id);
  if (from < 0) return;
  const [task] = rows.splice(from, 1),
    to = rows.findIndex((t) => t.id === target);
  if (to < 0) return;
  rows.splice(to + Number(after), 0, task);
  let i = 0;
  s.tasks = s.tasks.map((t) => (t.planId === p && t.day === d ? rows[i++] : t));
}
function taskIn(s: State, t: Task, w: Text) {
  return existing(
    s.tasks.find((x) => x.id === t.id && x.planId === t.planId && x.day === t.day),
    w,
  );
}
function hasHistory(s: State, id: string) {
  return s.sessions.some((x) => x.taskId === id) || s.active?.taskId === id;
}
function refs(s: State, planId: string, catId: string, w: Text) {
  existing(
    s.plans.find((p) => p.id === planId),
    w,
  );
  existing(
    s.categories.find((c) => c.id === catId),
    w,
  );
}
function minutesInput(n: number) {
  const i = input('number', String(n));
  i.min = '1';
  i.max = '1440';
  i.step = '1';
  i.required = true;
  return i;
}
function parseSubs(source: string) {
  return source
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const m = /^(?:[-*+]\s+)?\[([ xX])\]\s*(.*)$/.exec(line);
      return { name: (m ? m[2] : line).trim(), done: !!m && m[1].toLowerCase() === 'x' };
    })
    .filter((x) => x.name);
}
const weekdays = (first: number) => Array.from({ length: 7 }, (_, i) => (i + first) % 7);
function weekday(ctx: Context, n: number) {
  return new Intl.DateTimeFormat(ctx.state.prefs.lang, { weekday: 'short', timeZone: 'UTC' }).format(
    Date.UTC(2023, 0, 1 + n),
  );
}
function editor(
  ctx: Context,
  mode: 'task' | 'template',
  planId: string,
  row?: Task | Template,
  asTemplate = false,
) {
  const w = words(ctx),
    isTask = mode === 'task',
    sourceTask = row && 'day' in row ? row : undefined;
  const id = asTemplate ? undefined : row?.id,
    name = nameInput(row?.name),
    minutes = minutesInput(row?.minutes ?? 25),
    cat = options(ctx.state.categories, row?.catId);
  const fields: HTMLElement[] = [
    field(w('Name', '名称', '名前'), name),
    field(w('Category', '类别', 'カテゴリー'), cat),
    field(w('Planned minutes', '预计分钟数', '予定時間（分）'), minutes),
  ];
  const notes = el('textarea'),
    subs = el('textarea');
  const checked = new Map<number, HTMLInputElement>();
  if (sourceTask && !asTemplate && hasHistory(ctx.state, sourceTask.id)) {
    cat.disabled = true;
    fields.push(
      el(
        'small',
        'lt-muted',
        w(
          'The category is kept with its time records.',
          '已有计时记录，保留原类别。',
          '時間記録があるためカテゴリーは変更できません。',
        ),
      ),
    );
  }
  if (isTask) {
    notes.value = sourceTask?.notes ?? '';
    subs.value = sourceTask?.subs.map((x) => `[${x.done ? 'x' : ' '}] ${x.name}`).join('\n') ?? '';
    fields.push(
      field(w('Notes', '备注', 'メモ'), notes),
      field(w('Subtasks · one per line', '子任务 · 每行一项', 'サブタスク（1行に1件）'), subs),
    );
  } else {
    const days = el('fieldset', 'lt-days');
    days.append(el('legend', '', w('Repeat on', '重复日期', '繰り返す曜日')));
    for (const day of weekdays(ctx.state.prefs.weekStart ?? 1)) {
      const i = input('checkbox');
      i.checked = !row || !('weekdays' in row) || row.weekdays.includes(day);
      checked.set(day, i);
      const l = el('label');
      l.append(i, el('span', '', weekday(ctx, day)));
      days.append(l);
    }
    fields.push(days);
  }
  const title = isTask
    ? id
      ? w('Edit task', '编辑任务', 'タスクを編集')
      : w('Add task', '添加任务', 'タスクを追加')
    : id
      ? w('Edit template', '编辑模板', 'テンプレートを編集')
      : w('Add template', '添加模板', 'テンプレートを追加');
  modal(ctx, title, fields, w('Save', '保存', '保存'), async () => {
    const values = {
      name: required(name.value, w),
      minutes: minutes.valueAsNumber,
      catId: cat.value,
      planId,
    };
    const days = [...checked].filter(([, c]) => c.checked).map(([n]) => n);
    if (!isTask && !days.length)
      throw Error(w('Select at least one weekday.', '请至少选择一天。', '曜日を1つ以上選んでください。'));
    await ctx.mutate((s) => {
      refs(s, planId, cat.value, w);
      if (isTask) {
        const data = { ...values, notes: notes.value.trim(), subs: parseSubs(subs.value) };
        if (sourceTask && id) {
          const t = taskIn(s, sourceTask, w);
          if (
            t.name !== sourceTask.name ||
            t.minutes !== sourceTask.minutes ||
            t.catId !== sourceTask.catId ||
            t.notes !== sourceTask.notes ||
            JSON.stringify(t.subs) !== JSON.stringify(sourceTask.subs)
          )
            throw Error(
              w(
                'This task was edited elsewhere. Reopen the editor.',
                '任务已在其他位置修改，请重新打开。',
                '別の場所で変更されています。開き直してください。',
              ),
            );
          if (data.catId !== t.catId && hasHistory(s, t.id))
            throw Error(
              w(
                'A time record now uses this category.',
                '已有计时记录使用此类别。',
                '時間記録がこのカテゴリーを使用しています。',
              ),
            );
          Object.assign(t, data);
        } else s.tasks.push({ ...data, id: uid(), day: ctx.day, done: false });
      } else if (id) {
        Object.assign(
          existing(
            s.templates.find((x) => x.id === id),
            w,
          ),
          values,
          { weekdays: days },
        );
      } else s.templates.push({ ...values, id: uid(), weekdays: days });
    });
  });
}
function parseList(text: string, w: Text) {
  const rows = [];
  let index = 0;
  for (const raw of text.split(/\r?\n/)) {
    index++;
    const line = raw.trim();
    if (!line) continue;
    const m = /^(?:[-*+]\s+)?\[([ xX])\]\s+(.+)$/.exec(line);
    if (!m)
      throw Error(
        w(
          `Line ${index}: use - [ ] or - [x].`,
          `第 ${index} 行：请使用 - [ ] 或 - [x]。`,
          `${index} 行目：- [ ] または - [x] を使ってください。`,
        ),
      );
    const duration = /\s*(?:[-–—:：]\s*|\s+)(\d+)\s*(?:min(?:ute)?s?|m|分钟|分鐘|分)\s*$/i.exec(m[2]);
    const minutes = duration ? Number(duration[1]) : 25;
    const name = required(duration ? m[2].slice(0, duration.index) : m[2], w);
    if (minutes < 1 || minutes > 1440)
      throw Error(
        w(
          `Line ${index}: enter 1–1440 minutes.`,
          `第 ${index} 行：请输入 1–1440 分钟。`,
          `${index} 行目：1〜1440分で入力してください。`,
        ),
      );
    rows.push({ name, minutes, done: m[1].toLowerCase() === 'x' });
  }
  if (!rows.length)
    throw Error(w('Paste a checklist first.', '请先粘贴任务清单。', 'チェックリストを貼り付けてください。'));
  return rows;
}
function pasteList(ctx: Context, planId: string, text = '') {
  const w = words(ctx),
    box = el('textarea');
  box.rows = 7;
  box.placeholder = '- [ ] Reading — 15 min';
  box.value = text;
  box.required = true;
  const cat = options(ctx.state.categories);
  modal(
    ctx,
    w('Paste list', '粘贴清单', 'リストを貼り付け'),
    [
      field(w('Markdown checklist', 'Markdown 任务清单', 'Markdown チェックリスト'), box),
      el(
        'small',
        'lt-muted',
        w(
          'Without a duration, each task gets 25 minutes.',
          '未注明时长的任务默认为 25 分钟。',
          '時間の指定がないタスクは25分になります。',
        ),
      ),
      field(w('Category', '类别', 'カテゴリー'), cat),
    ],
    w('Add tasks', '导入任务', '追加'),
    async () => {
      const rows = parseList(box.value, w);
      await ctx.mutate((s) => {
        refs(s, planId, cat.value, w);
        for (const row of rows)
          s.tasks.push({ ...row, id: uid(), planId, catId: cat.value, day: ctx.day, notes: '', subs: [] });
      });
    },
  );
}
// Keep disclosure state through the shell's transactional re-renders, not in the backup.
const expanded = new Set<string>();
function playIcon() {
  const ns = 'http://www.w3.org/2000/svg',
    svg = document.createElementNS(ns, 'svg'),
    path = document.createElementNS(ns, 'path');
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', 'M6.5 4.5 15 10l-8.5 5.5z');
  svg.append(path);
  return svg;
}
function taskRow(ctx: Context, t: Task, index: number, total: number, logged: number) {
  const w = words(ctx),
    s = ctx.state,
    cat = s.categories.find((c) => c.id === t.catId),
    isActive = s.active?.taskId === t.id;
  const row = el('li', 'lt-row' + (t.done ? ' lt-done' : '') + (isActive ? ' lt-active' : ''));
  row.dataset.id = t.id;
  const check = input('checkbox');
  check.checked = t.done;
  tagged(check, w('Complete: ', '完成：', '完了：') + t.name);
  check.onchange = () => {
    const value = check.checked;
    check.disabled = true;
    void ctx
      .mutate((s) => {
        taskIn(s, t, w).done = value;
      })
      .catch((e) => {
        check.checked = t.done;
        notify(e);
      })
      .finally(() => {
        check.disabled = false;
      });
  };
  const detail = el('details', 'lt-detail'),
    summary = el('summary');
  detail.open = expanded.has(t.id);
  detail.ontoggle = () => {
    if (detail.isConnected) {
      if (detail.open) expanded.add(t.id);
      else expanded.delete(t.id);
    }
  };
  const name = el('span', 'lt-name', t.name),
    meta = el('span', 'lt-meta');
  meta.append(
    catMark(cat),
    el('span', '', cat?.name ?? ''),
    el('span', 'lt-time', t.minutes + ' ' + w('min', '分钟', '分')),
  );
  summary.append(name, meta);
  detail.append(summary);
  const play = button('', () => ctx.startTask(t.id), 'lt-play');
  tagged(
    play,
    (isActive ? w('Timing: ', '正在计时：', '計測中：') : w('Start ', '开始计时：', '開始：')) + t.name,
  );
  play.append(playIcon());
  play.disabled = !!s.active;
  if (s.active && !isActive)
    play.title = w(
      'Finish the active timer before starting another.',
      '请先结束当前计时。',
      '現在のタイマーを終了してください。',
    );
  const body = el('div', 'lt-body');
  body.append(
    el(
      'p',
      'lt-muted',
      w('Recorded: ', '已记录：', '記録：') +
        Math.floor(logged / 60000) +
        ' ' +
        w('min', '分钟', '分') +
        (logged % 60000 ? ' ' + Math.floor((logged % 60000) / 1000) + ' ' + w('sec', '秒', '秒') : ''),
    ),
  );
  if (t.notes) body.append(el('p', 'lt-notes', t.notes));
  t.subs.forEach((sub, n) => {
    const l = el('label', 'lt-sub'),
      c = input('checkbox');
    c.checked = sub.done;
    l.append(c, el('span', '', sub.name));
    c.onchange = () => {
      const done = c.checked;
      void ctx
        .mutate((st) => {
          const cur = taskIn(st, t, w);
          if (cur.subs.length !== t.subs.length || cur.subs.some((x, i) => x.name !== t.subs[i].name))
            throw Error(
              w(
                'Subtasks have changed. Reopen the task.',
                '子任务已变更，请重新打开。',
                'サブタスクが変更されました。開き直してください。',
              ),
            );
          cur.subs[n].done = done;
        })
        .catch((err) => {
          c.checked = sub.done;
          notify(err);
        });
    };
    body.append(l);
  });
  const actions = el('div', 'lt-actions');
  const history = hasHistory(s, t.id),
    protectedMsg = w(
      'Keep this task with its time records. You can copy it instead.',
      '为保留计时记录，不能移动或删除此任务。可以复制任务。',
      '時間記録があるため移動・削除できません。コピーは可能です。',
    );
  const copy = button(w('Copy', '复制', 'コピー'), () =>
    write(ctx, (st) => {
      const src = taskIn(st, t, w);
      st.tasks.push({ ...src, id: uid(), done: false, subs: src.subs.map((x) => ({ ...x, done: false })) });
    }),
  );
  const move = button(w('Move to tomorrow', '移至明天', '翌日に移動'), () =>
    write(ctx, (st) => {
      const current = taskIn(st, t, w);
      if (hasHistory(st, t.id) || current.done)
        throw Error(
          w(
            'Only unfinished tasks without time records can be moved.',
            '只能移动未完成且无计时记录的任务。',
            '未完了で記録のないタスクのみ移動できます。',
          ),
        );
      current.day = tomorrow(t.day);
    }),
  );
  move.disabled = t.done || history;
  const del = button(w('Delete', '删除', '削除'), () =>
    confirmRemove(ctx, t.name, (st) => {
      taskIn(st, t, w);
      if (hasHistory(st, t.id)) throw Error(protectedMsg);
      st.tasks = st.tasks.filter((x) => x.id !== t.id);
      expanded.delete(t.id);
    }),
  );
  del.disabled = history;
  actions.append(
    button(w('Just 5 minutes', '只学 5 分钟', 'まず5分'), () => ctx.startTask(t.id,true)),
      button(w('Edit', '编辑', '編集'), () => editor(ctx, 'task', t.planId, t)),
    copy,
    move,
    button(w('Save as template', '存为模板', 'テンプレートに保存'), () =>
      editor(ctx, 'template', t.planId, t, true),
    ),
  );
  for (const dir of [-1, 1]) {
    const b = button(dir < 0 ? w('Move up', '上移', '上へ') : w('Move down', '下移', '下へ'), () =>
      write(ctx, (st) => {
        taskIn(st, t, w);
        const rows = dayTasks(st, t.planId, t.day),
          dest = rows[rows.findIndex((x) => x.id === t.id) + dir];
        if (dest) reorder(st, t.planId, t.day, t.id, dest.id, dir > 0);
      }),
    );
    b.disabled = index + dir < 0 || index + dir >= total;
    actions.append(b);
  }
  actions.append(del);
  body.append(actions);
  if (history) body.append(el('small', 'lt-muted', protectedMsg));
  detail.append(body);
  const grip = el('span', 'lt-grip', '⠿');
  grip.draggable = true;
  grip.title = w('Drag to reorder', '拖动排序', 'ドラッグして並べ替え');
  grip.setAttribute('aria-hidden', 'true');
  const mime = 'application/x-learning-space-task';
  grip.ondragstart = (e) => {
    if (e.dataTransfer) {
      e.dataTransfer.setData(mime, t.id);
      e.dataTransfer.effectAllowed = 'move';
    }
  };
  const below = (y: number) => {
    const rect = row.getBoundingClientRect();
    return y > rect.top + rect.height / 2;
  };
  row.ondragover = (e) => {
    if (e.dataTransfer?.types.includes(mime)) {
      e.preventDefault();
      row.dataset.drop = below(e.clientY) ? 'after' : 'before';
    }
  };
  row.ondragleave = () => {
    delete row.dataset.drop;
  };
  row.ondrop = (e) => {
    delete row.dataset.drop;
    const id = e.dataTransfer?.getData(mime);
    if (!id) return;
    e.preventDefault();
    const after = below(e.clientY);
    write(ctx, (st) => reorder(st, t.planId, t.day, id, t.id, after));
  };
  row.append(check, detail, play, grip);
  return row;
}
export function renderTasks(root: HTMLElement, ctx: Context): void {
  const restore = rememberFocus(root),
    w = words(ctx),
    s = ctx.state,
    p = s.prefs.planId,
    rows = dayTasks(s, p, ctx.day);
  const key = JSON.stringify([p, ctx.day]);
  const old = root.querySelector<HTMLElement>('.lt-tasks');
  const draft =
    old?.dataset.scope === key ? old.querySelector<HTMLInputElement>('.lt-quick input')?.value : undefined;
  const ui = panel(root, 'lt-tasks');
  ui.dataset.scope = key;
  const quick = el('form', 'lt-quick'),
    name = nameInput(draft);
  name.placeholder = w('Quick add a task…', '快速添加任务…', 'タスクをすばやく追加…');
  name.setAttribute('aria-label', name.placeholder);
  const b = el('button', '', w('Add', '添加', '追加'));
  b.type = 'submit';
  quick.append(name, b);
  name.onpaste = (e) => {
    const text = e.clipboardData?.getData('text/plain') ?? '';
    if (/^\s*(?:[-*+]\s+)?\[[ xX]\]\s+/m.test(text)) {
      e.preventDefault();
      pasteList(ctx, p, text);
    }
  };
  quick.onsubmit = async (e) => {
    e.preventDefault();
    if (b.disabled) return;
    b.disabled = true;
    try {
      const value = required(name.value, w);
      name.readOnly = true;
      await ctx.mutate((st) => {
        const catId = existing(st.categories[0], w).id;
        refs(st, p, catId, w);
        st.tasks.push({
          id: uid(),
          name: value,
          minutes: 25,
          planId: p,
          catId,
          day: ctx.day,
          done: false,
          notes: '',
          subs: [],
        });
      });
      const live = root.querySelector<HTMLInputElement>('.lt-quick input');
      if (live && live.closest<HTMLElement>('.lt-tasks')?.dataset.scope === key && live.value === name.value)
        live.value = '';
    } catch (err) {
      notify(err);
    } finally {
      b.disabled = false;
      name.readOnly = false;
    }
  };
  const tally = el('span', 'lt-count', rows.filter((x) => x.done).length + ' / ' + rows.length);
  const title = section(w('Daily tasks', '今日任务', '今日のタスク'), tally);
  ui.append(title, quick);
  const list = el('ol', 'lt-list');
  const logged = new Map<string, number>();
  for (const session of s.sessions) {
    if (session.taskId)
      logged.set(
        session.taskId,
        (logged.get(session.taskId) ?? 0) + session.intervals.reduce((n, [a, b]) => n + b - a, 0),
      );
  }
  rows.forEach((t, i) => list.append(taskRow(ctx, t, i, rows.length, logged.get(t.id) ?? 0)));
  ui.append(
    rows.length
      ? list
      : blank(
          w('No tasks planned for this day.', '这一天还没有安排任务。', 'この日のタスクはまだありません。'),
        ),
  );
  const footer = el('div', 'lt-actions lt-bottom');
  footer.append(
    button(w('Add task', '添加任务', 'タスクを追加'), () => editor(ctx, 'task', p)),
    button(w('Paste list', '粘贴清单', 'リストを貼り付け'), () => pasteList(ctx, p)),
  );
  ui.append(footer);
  restore();
}
function namedEditor(ctx: Context, kind: 'plan' | 'category', id?: string) {
  const w = words(ctx),
    isPlan = kind === 'plan',
    source = (isPlan ? ctx.state.plans : ctx.state.categories).find((x) => x.id === id),
    name = nameInput(source?.name);
  const color = input('color', ctx.state.categories.find((x) => x.id === id)?.color ?? '#819cc3'),
    fields = [field(w('Name', '名称', '名前'), name)];
  if (!isPlan) fields.push(field(w('Category color', '类别颜色', 'カテゴリーの色'), color));
  const title = isPlan
    ? id
      ? w('Rename plan', '重命名计划', 'プラン名を変更')
      : w('New plan', '新建计划', '新規プラン')
    : id
      ? w('Edit category', '编辑类别', 'カテゴリーを編集')
      : w('New category', '新建类别', '新規カテゴリー');
  modal(ctx, title, fields, w('Save', '保存', '保存'), async () => {
    const value = required(name.value, w);
    await ctx.mutate((s) => {
      if (isPlan) {
        if (id)
          existing(
            s.plans.find((x) => x.id === id),
            w,
          ).name = value;
        else {
          const p = { id: uid(), name: value };
          s.plans.push(p);
          s.prefs.planId = p.id;
        }
      } else if (id)
        Object.assign(
          existing(
            s.categories.find((x) => x.id === id),
            w,
          ),
          { name: value, color: color.value },
        );
      else s.categories.push({ id: uid(), name: value, color: color.value });
    });
  });
}
function planProtected(s: State, id: string) {
  return (
    s.plans.length <= 1 ||
    s.tasks.some((t) => t.planId === id) ||
    s.templates.some((t) => t.planId === id) ||
    s.sessions.some((x) => x.planId === id) ||
    s.active?.planId === id
  );
}
function categoryProtected(s: State, id: string) {
  return (
    id === 'free' ||
    s.tasks.some((t) => t.catId === id) ||
    s.templates.some((t) => t.catId === id) ||
    s.sessions.some((x) => x.catId === id) ||
    s.active?.catId === id
  );
}
export function renderPlans(root: HTMLElement, ctx: Context): void {
  const restore = rememberFocus(root),
    w = words(ctx),
    s = ctx.state,
    p = s.prefs.planId,
    ui = panel(root, 'lt-plans'),
    plan = existing(
      s.plans.find((x) => x.id === p),
      w,
    );
  const switcher = options(s.plans, p);
  switcher.onchange = () => {
    const id = switcher.value;
    void ctx
      .mutate((st) => {
        existing(
          st.plans.find((x) => x.id === id),
          w,
        );
        st.prefs.planId = id;
      })
      .catch((e) => {
        switcher.value = p;
        notify(e);
      });
  };
  const plans = el('section', 'lt-group');
  plans.append(
    section(
      w('Learning plans', '学习计划', '学習プラン'),
      button(w('New plan', '新建计划', '新規プラン'), () => namedEditor(ctx, 'plan')),
    ),
  );
  const controls = el('div', 'lt-actions');
  const protectedPlan = w(
    'Keep at least one plan. Only empty plans without time records can be deleted.',
    '至少保留一个计划。只能删除没有任务、模板和计时记录的空计划。',
    'プランは1つ以上必要です。タスク・テンプレート・記録のないプランのみ削除できます。',
  );
  const remove = button(w('Delete plan', '删除计划', 'プランを削除'), () =>
    confirmRemove(ctx, plan.name, (st) => {
      if (planProtected(st, p)) throw Error(protectedPlan);
      st.plans = st.plans.filter((x) => x.id !== p);
      st.materialized = st.materialized.filter((key) => key.slice(0, -11) !== p);
      if (st.prefs.planId === p) st.prefs.planId = st.plans[0].id;
    }),
  );
  remove.disabled = planProtected(s, p);
  if (remove.disabled) remove.title = protectedPlan;
  controls.append(
    button(w('Rename plan', '重命名计划', 'プラン名を変更'), () => namedEditor(ctx, 'plan', p)),
    remove,
  );
  plans.append(field(w('Current plan', '当前计划', '現在のプラン'), switcher), controls);
  if (remove.disabled) plans.append(el('small', 'lt-muted', protectedPlan));
  ui.append(plans);
  const templates = el('section', 'lt-group');
  templates.append(
    section(
      w('Weekly templates', '每周任务模板', '週間テンプレート'),
      button(w('Add template', '添加模板', 'テンプレートを追加'), () => editor(ctx, 'template', p)),
      'h3',
    ),
    el(
      'p',
      'lt-muted',
      w(
        'Templates fill a day the first time you open it. Changes leave existing tasks untouched.',
        '首次打开某一天时会按模板生成任务，修改模板不会影响已生成的清单。',
        'その日を初めて開いたときにタスクが作成されます。変更しても作成済みのタスクには影響しません。',
      ),
    ),
  );
  const rows = s.templates.filter((x) => x.planId === p);
  if (!rows.length)
    templates.append(
      blank(
        w(
          'No recurring tasks in this plan.',
          '这个计划还没有重复任务。',
          'このプランに繰り返すタスクはありません。',
        ),
      ),
    );
  for (const t of rows) {
    const row = el('div', 'lt-manage-row'),
      desc = el('div', 'lt-description'),
      cat = s.categories.find((c) => c.id === t.catId),
      meta = el('span', 'lt-meta');
    meta.append(
      catMark(cat),
      el('span', '', cat?.name),
      el('span', '', `${t.minutes} ${w('min', '分钟', '分')}`),
    );
    const frequency =
      t.weekdays.length === 7
        ? w('Every day', '每天', '毎日')
        : weekdays(s.prefs.weekStart)
            .filter((n) => t.weekdays.includes(n))
            .map((n) => weekday(ctx, n))
            .join(' / ');
    row.dataset.id = 'tpl:' + t.id;
    desc.append(el('strong', '', t.name), meta, el('small', 'lt-muted', frequency));
    const actions = el('div', 'lt-actions');
    actions.append(
      button(w('Add to day', '添加至当天', 'この日に追加'), () =>
        write(ctx, (st) => {
          const v = existing(
            st.templates.find((x) => x.id === t.id),
            w,
          );
          st.tasks.push({
            id: uid(),
            planId: p,
            catId: v.catId,
            name: v.name,
            minutes: v.minutes,
            day: ctx.day,
            done: false,
            notes: '',
            subs: [],
          });
        }),
      ),
      button(w('Edit', '编辑', '編集'), () => editor(ctx, 'template', p, t)),
      button(w('Delete', '删除', '削除'), () =>
        confirmRemove(ctx, t.name, (st) => {
          st.templates = st.templates.filter((x) => x.id !== t.id);
        }),
      ),
    );
    row.append(desc, actions);
    templates.append(row);
  }
  ui.append(templates);
  const cats = el('section', 'lt-group');
  cats.append(
    section(
      w('Categories', '学习类别', 'カテゴリー'),
      button(w('New category', '新建类别', '新規カテゴリー'), () => namedEditor(ctx, 'category')),
      'h3',
    ),
    el(
      'p',
      'lt-muted',
      w(
        'Names and colors are shared across plans. Categories used by a task, template or timer are kept.',
        '类别名称和颜色在计划之间共享。被任务、模板或计时记录使用的类别不能删除。',
        '名前と色は全プラン共通です。タスク・テンプレート・記録で使用中のカテゴリーは削除できません。',
      ),
    ),
  );
  for (const c of s.categories) {
    const row = el('div', 'lt-manage-row'),
      label = el('span', 'lt-category');
    row.dataset.id = 'cat:' + c.id;
    label.append(catMark(c), el('span', '', c.name));
    const actions = el('div', 'lt-actions');
    const reason = w(
      'This category is reserved or in use.',
      '此类别为系统保留或正在使用。',
      '使用中または予約済みのカテゴリーです。',
    );
    const del = button(w('Delete', '删除', '削除'), () =>
      confirmRemove(ctx, c.name, (st) => {
        if (categoryProtected(st, c.id)) throw Error(reason);
        st.categories = st.categories.filter((x) => x.id !== c.id);
      }),
    );
    del.disabled = categoryProtected(s, c.id);
    if (del.disabled) del.title = reason;
    actions.append(
      button(w('Edit', '编辑', '編集'), () => namedEditor(ctx, 'category', c.id)),
      del,
    );
    row.append(label, actions);
    cats.append(row);
  }
  ui.append(cats);
  restore();
}
