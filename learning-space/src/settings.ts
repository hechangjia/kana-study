import { initial, type Context, type State } from './model.ts';
import { backupJSON, parseBackup, sessionsCSV, validPreferences } from './validate.ts';
import './settings.css';
import {calendar} from './calendar';
import {pendingRound} from './pomodoro';
import {mergeCSV} from './csv-import';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}
function download(body: string, format: 'json'|'csv', label: string) {
  const url = URL.createObjectURL(new Blob([body], {type: format === 'json' ? 'application/json' : 'text/csv;charset=utf-8'}));
  const a = el('a'); a.href = url;
  a.download = `learning-space-${label}-${new Date().toISOString().replace(/[:.]/g,'-')}.${format}`;
  a.hidden = true; document.body.append(a);
  try { a.click(); } finally { a.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 60_000); }
}
function button(label: string, fn: () => void) {
  const b = el('button', label); b.type = 'button'; b.onclick = fn; return b;
}
function select(options: [string, string][], value: string) {
  const s = el('select'); for (const [id,label] of options) s.add(new Option(label,id)); s.value = value; return s;
}
function number(value: number) {
  const i = el('input'); i.type = 'number'; i.min = '1'; i.max = '1440'; i.step = '1'; i.required = true; i.value = String(value); return i;
}
function check(value: boolean) { const i = el('input'); i.type = 'checkbox'; i.checked = value; return i; }
function label(text: string, control: HTMLElement) {
  const l = el('label'); control.setAttribute('aria-label', text); l.append(el('span', text), control); return l;
}
export function renderSettings(root: HTMLElement, ctx: Context) {
  const p = ctx.state.prefs;
  const w = (zh:string,en:string,ja:string) => p.lang === 'en' ? en : p.lang === 'ja' ? ja : zh;
  const page = el('div'); page.className = 'ls-settings'; page.dataset.noI18n = '';
  const form = el('form'); page.append(form);
  const section = (parent: HTMLElement, title: string, hint?: string) => {
    const sec = el('section'), body = el('div'); sec.append(el('h2',title)); if (hint) sec.append(el('p',hint));
    body.className = 'ls-settings-fields'; sec.append(body); parent.append(sec); return body;
  };
  const display = section(form, w('显示与时间','Display & time','表示と時刻'));
  const theme = select([['system',w('跟随系统','System','システム')],['light',w('浅色','Light','ライト')],['dark',w('深色','Dark','ダーク')]],p.theme);
  const lang = select([['zh','简体中文'],['en','English'],['ja','日本語']], p.lang);
  const week = select([['1',w('星期一','Monday','月曜日')],['0',w('星期日','Sunday','日曜日')]],String(p.weekStart));
  const clock = select([['24',w('24 小时制','24-hour','24時間制')],['12',w('12 小时制','12-hour','12時間制')]],p.clock12?'12':'24');
  display.append(label(w('主题','Theme','テーマ'),theme), label(w('界面语言','Language','表示言語'),lang),
    label(w('时间格式','Clock format','時刻形式'),clock),label(w('每周起始日','First day of week','週の開始日'),week));

  const study = section(form,w('学习目标与热力图','Goals & heatmap','学習目標とヒートマップ'));
  const goal = number(p.goal), color = el('input'); color.type = 'color'; color.value = p.heatColor;
  study.append(label(w('每日目标（分钟）','Daily goal (minutes)','一日の目標（分）'),goal),label(w('热力图颜色','Heatmap color','ヒートマップの色'),color));
  const cutoffs = el('fieldset'); cutoffs.append(el('legend',w('热力图分级上限（分钟）','Heatmap level upper bounds (minutes)','ヒートマップ各段階の上限（分）')));
  const thresholds = p.thresholds.map((n,i) => {const input = number(n); cutoffs.append(label(w(`第 ${i+1} 级`,`Level ${i+1}`,`レベル ${i+1}`),input)); return input;});
  study.append(cutoffs);
  const toPlans = el('a',w('在学习计划中管理类别与配色 →','Manage categories and colors in Plans →','学習計画でカテゴリーと色を管理 →')); toPlans.href = '#plans'; study.append(toPlans);

  const signals = section(form,w('计时提醒','Timer alerts','タイマーの通知'));
  const sound = check(p.sound), notify = check(p.notify && typeof Notification !== 'undefined' && Notification.permission === 'granted');
  signals.append(label(w('结束时播放提示音','Play a sound at the end','終了時に音を鳴らす'),sound),label(w('发送浏览器通知','Show browser notifications','ブラウザー通知を表示'),notify));
  const save = el('button',w('保存偏好设置','Save preferences','設定を保存')); save.className = 'primary'; save.type='submit';
  const saveRow = el('div'); saveRow.className = 'ls-settings-actions'; saveRow.append(save); form.append(saveRow);
  // The parent shell may render a fresh settings page as part of a successful transaction.
  const status = (key: string, message: string) => { const node = root.querySelector(`[data-settings-status="${key}"]`); if (node) node.textContent = message; };
  const output = (key: string) => {const o = el('p'); o.setAttribute('role','status'); o.dataset.settingsStatus = key; return o;}; saveRow.append(output('prefs'));
  const failure = w('未能保存更改，请重试。','Could not save changes. Please retry.','保存できませんでした。再度お試しください。');
  form.onsubmit = async event => {
    event.preventDefault(); if (save.disabled) return;
    const values = {theme:theme.value, lang:lang.value, goal:goal.valueAsNumber, heatColor:color.value, thresholds:thresholds.map(i=>i.valueAsNumber),
      weekStart:Number(week.value), clock12:clock.value==='12', sound:sound.checked, notify:notify.checked};
    if (!(values.thresholds[0]<values.thresholds[1] && values.thresholds[1]<values.thresholds[2])) {
      status('prefs',w('三个阈值必须依次增大。','Each threshold must exceed the previous one.','しきい値を小さい順に入力してください。')); thresholds[1].focus(); return;
    }
    save.disabled = true; let permissionNote = '';
    try {
      if (values.notify) {
        try { values.notify = typeof Notification !== 'undefined' && (Notification.permission === 'granted' ||
            (Notification.permission === 'default' && await Notification.requestPermission() === 'granted')); }
        catch { values.notify = false; }
        if (!values.notify) permissionNote = w('浏览器未授权通知，其他设置已保存。','Notifications are unavailable. Other settings saved.','通知が許可されていません。他の設定は保存しました。');
      }
      await ctx.mutate(s => {
        const prefs = {...s.prefs, ...values};
        if (!validPreferences(prefs, new Set(s.plans.map(plan=>plan.id)))) throw new Error(failure);
        s.prefs = prefs;
      });
      notify.checked = values.notify;
      status('prefs',permissionNote || w('设置已保存。','Preferences saved.','設定を保存しました。'));
    } catch { status('prefs',failure); } finally { save.disabled = false; }
  };
  const data = section(page,w('备份与恢复','Backup & restore','バックアップと復元'),w('JSON 包含全部学习空间数据，可用于迁移或恢复。CSV 只包含已完成的计时记录。','JSON includes all Learning Space data for restore or transfer. CSV contains completed study intervals only.','JSON はすべての学習データの移行・復元用です。CSV には終了済みの学習記録のみ含まれます。'));
  data.className='ls-settings-actions';
  const exportFile = (format: 'json'|'csv') => {try {
    download(format==='json' ? backupJSON(ctx.state) : sessionsCSV(ctx.state), format, format==='json'?'backup':'sessions');
    status('data',w('已请求下载，请检查浏览器下载列表。','Download requested. Check your downloads.','ダウンロード一覧をご確認ください。'));
  } catch {status('data',w('无法导出文件。','Export failed.','エクスポートできませんでした。'));}};
  const file = el('input'); file.type='file'; file.accept='.json,application/json'; file.hidden=true;
  let replacing = false;
  const replace = async (next: State, reason: 'import'|'reset') => {
    replacing = true;
    try {
      await ctx.mutate(s => { download(backupJSON(s),'json',`before-${reason}`); Object.assign(s,next); },reason);
      status('data',w('操作已完成，旧数据已请求下载为 JSON 备份。','Done. A JSON download of the previous data was requested.','完了しました。変更前の JSON バックアップはダウンロード一覧をご確認ください。'));
    } catch {status('data',failure);} finally {replacing = false;}
  };
  file.onchange = async () => {
    const selected = file.files?.[0]; file.value = ''; if (!selected || replacing) return;
    if (selected.size > 32*1024*1024) {status('data',w('文件超过 32 MiB，未导入。','File exceeds 32 MiB. Nothing imported.','32 MiB を超えるため読み込めません。')); return;}
    let next: State;
    try {next = parseBackup(await selected.text());} catch {
      status('data',w('不是有效的学习空间 v1/v2/v3 备份。现有数据未更改。','Invalid Learning Space v1/v2/v3 backup. Existing data was not changed.','有効な学習スペース v1/v2/v3 バックアップではありません。既存データは変更されていません。')); return;
    }
    if (!page.isConnected || replacing) return;
    const preview = `${next.plans.length} ${w('个计划','plans','件の計画')} · ${next.tasks.length} ${w('个任务','tasks','件のタスク')} · ${next.sessions.length} ${w('条学习记录','sessions','件の学習記録')} · ${next.journal.length} ${w('篇日志','journal entries','件の日誌')}`;
    const timerNote = next.active ? w('学习计时将暂停恢复，不补算离开时间。','Study timer restores paused; time away is excluded.','学習タイマーは一時停止で復元し、離席時間は加算しません。') : pendingRound(next)?.restAt!==undefined ? w('休息按原开始时间恢复，不计入学习时长。','The break keeps its original start time and is not study time.','休憩は元の開始時刻を引き継ぎ、学習時間に含みません。') : '';
    if (window.confirm(`${selected.name}\n${preview}${timerNote?"\n"+timerNote:""}\n\n`+w('导入将替换本学习空间的全部数据，并下载替换前的备份。继续吗？','Replace all Learning Space data and download the previous backup?','学習スペースの全データを置き換えますか？変更前のバックアップをダウンロードします。'))) await replace(next,'import');
  };
  data.append(button(w('下载 JSON 备份','Download JSON backup','JSON バックアップ'),()=>exportFile('json')),button(w('导出学习记录 CSV','Export sessions CSV','記録を CSV 出力'),()=>exportFile('csv')),
    button(w('从 JSON 恢复','Restore from JSON','JSON から復元'),()=>file.click()),file);
  data.append(button(w('导出日历 .ics','Export calendar .ics','カレンダー .ics 出力'),()=>{const url=URL.createObjectURL(new Blob([calendar(ctx.state)],{type:'text/calendar;charset=utf-8'}));const a=el('a');a.href=url;a.download='learning-sessions.ics';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)}));
  const csv=el('input');csv.type='file';csv.accept='.csv,text/csv';csv.hidden=true;
  csv.onchange=async()=>{const f=csv.files?.[0];csv.value='';if(!f)return;try{if(f.size>32*1024*1024)throw Error('32 MiB limit');const raw=await f.text();const preview=mergeCSV(structuredClone(ctx.state),raw);if(!preview.added){status('data',w('没有新记录；相同会话已跳过。','No new sessions; duplicates skipped.','追加なし。同じ記録はスキップしました。'));return}if(!confirm(w('合并会话？不替换现有数据。','Merge sessions without replacing existing data?','既存の記録を残して追加しますか？')+' +'+preview.added+' / '+preview.skipped+' '+w('重复','duplicates','重複')))return;await ctx.mutate(s=>{mergeCSV(s,raw)},'import');status('data',w('CSV 已合并。','CSV merged.','CSV を追加しました。'))}catch(e){status('data',w('未导入：','Nothing imported: ','追加しませんでした：')+String(e))}};
  data.append(button(w('合并本应用 CSV','Merge app CSV','アプリの CSV を追加'),()=>csv.click()),csv);
  data.parentElement!.append(output('data'));
  const reset = section(page,w('重置学习空间','Reset Learning Space','学習スペースの初期化'),w('移除自建计划、任务和计时记录，恢复默认设置。不会清除假名练习或其他站点数据。','Remove custom plans, tasks and sessions and restore defaults. Kana practice and other site data are not affected.','独自の計画・タスク・学習記録を削除し、初期設定に戻します。かな練習などの他のデータは削除しません。'));
  reset.className='ls-settings-actions'; reset.append(button(w('清除学习空间数据…','Clear Learning Space data…','学習データを消去…'),async()=>{
    if (replacing || !window.confirm(w('准备重置全部学习空间数据？此操作不能撤销。','Reset all Learning Space data? This cannot be undone.','学習スペースの全データを初期化しますか？元には戻せません。'))) return;
    if (window.confirm(w('最后确认：下载旧数据备份并恢复初始状态？','Final confirmation: download the previous backup and restore defaults?','最終確認：以前のデータをダウンロードし、初期状態に戻しますか？'))) await replace(initial(),'reset');
  }));
  root.replaceChildren(page);
}
