import type {Context, Preferences} from './model';

type Lang = Preferences['lang'];
type Row = readonly [zh: string, en: string, ja: string];
const column = {zh:0, en:1, ja:2} as const;
const copy: Row[] = [
  ['每日学习目标','Daily study goal','一日の学習目標'],
  ['跳到学习内容','Skip to study content','学習内容へスキップ'],
  ['学习空间导航','Learning Space navigation','学習スペースのナビゲーション'],
  ['资源','Library','資料'], ['资源库','Resource library','資料ライブラリ'], ['日志','Journal','日誌'], ['学习日志','Learning journal','学習日誌'], ['今日','Today','今日'], ['计划','Planned','予定'], ['记录','History','履歴'], ['设置','Settings','設定'],
  ['五十音手帖 ↗','Kana Notebook ↗','五十音手帖 ↗'], ['数据仅保存在此浏览器','Data stays in this browser','データはこのブラウザーにのみ保存されます'],
  ['备份与设置','Backup & settings','バックアップと設定'], ['学习空间','Learning Space','学習スペース'],
  ['正在读取本地记录…','Loading local records…','ローカルの記録を読み込み中…'],
  ['学习计划','Study plans','学習計画'], ['学习记录','Study history','学習履歴'], ['当前计划','Current plan','現在の計画'],
  ['今日已学','Studied today','今日の学習時間'], ['今日计划','Planned today','今日の予定時間'], ['已完成任务','Tasks completed','完了したタスク'],
  ['连续学习','Study streak','連続学習日数'], ['夜深了','Good evening','こんばんは'], ['早上好','Good morning','おはようございます'],
  ['下午好','Good afternoon','こんにちは'], ['晚上好','Good evening','こんばんは'],
  ['保存','Save','保存'], ['取消','Cancel','キャンセル'], ['编辑','Edit','編集'], ['删除','Delete','削除'],
  ['学习时间分布','Study time breakdown','学習時間の内訳'], ['统计范围','Period','集計期間'], ['时间分布','Time breakdown','時間の内訳'],
  ['当日','Selected day','選択した日'], ['本周','This week','今週'], ['本月','This month','今月'], ['本年','This year','今年'], ['全部时间','All time','全期間'],
  ['实际','Actual','実績'], ['实际学习','Actual study time','学習実績'], ['计划学习','Planned study time','学習予定'], ['差额为零','On target','予定どおり'],
  ['所选范围内没有计划或学习记录。','No plans or study records for this period.','この期間に予定や学習記録はありません。'],
  ['学习足迹','Study activity','学習カレンダー'], ['年度','Year','年'], ['年度学习热力图，使用方向键浏览日期','Annual study activity. Use the arrow keys to browse dates.','年間の学習カレンダー。矢印キーで日付を移動できます。'],
  ['学习时长色阶','Study duration scale','学習時間の色分け'], ['少','Less','少'], ['多','More','多'], ['当前连续','Current streak','現在の連続日数'], ['最长连续','Longest streak','最長連続日数'],
  ['年度学习时长','Study time this year','年間学習時間'], ['年度活跃天数','Active days this year','年間学習日数'], ['活跃日日均','Average per active day','学習日あたりの平均'],
  ['学习趋势','Study trends','学習時間の推移'], ['按时间汇总','Group by','集計単位'], ['每日','Daily','日別'], ['每周','Weekly','週別'], ['每月','Monthly','月別'],
  ['这段时间还没有学习记录或计划。','No study records or plans in this period.','この期間に学習記録や予定はありません。'],
  ['每日明细','Daily details','日別の詳細'], ['当日明细','Day details','当日の詳細'], ['已有记录','Recorded dates','記録のある日'], ['选择日期','Select a date','日付を選択'],
  ['补录学习','Log study time','学習時間を追加'], ['学习会话','Study sessions','学習セッション'], ['当天还没有学习会话。','No study sessions on this day.','この日の学習セッションはありません。'],
  ['每日任务','Daily tasks','その日のタスク'], ['当天没有计划任务。','No tasks planned for this day.','この日の予定タスクはありません。'],
  ['编辑学习会话','Edit study session','学習セッションを編集'], ['补录学习会话','Add study session','学習セッションを追加'],
  ['会话名称','Session name','セッション名'], ['学习类别','Study category','学習カテゴリー'], ['关联任务','Linked task','関連タスク'], ['不关联任务','No linked task','関連タスクなし'],
  ['学习时段','Study intervals','学習した時間帯'], ['使用设备本地时间。时段之间的暂停不计入学习时长。','Use local time. Breaks between intervals do not count as study time.','端末の現地時刻で入力してください。時間帯の間の休憩は学習時間に含まれません。'],
  ['添加时段','Add interval','時間帯を追加'], ['开始','Start','開始'], ['结束','End','終了'], ['移除','Remove','削除する'], ['移除此时段','Remove this interval','この時間帯を削除'], ['保存记录','Save record','記録を保存'],
  ['请输入会话名称。','Enter a session name.','セッション名を入力してください。'], ['请输入完整的本地日期和时间。','Enter a complete local date and time.','現地の日付と時刻を入力してください。'],
  ['此日期或时间在本地时区不存在。','This date or time does not exist in your time zone.','この日時はお使いのタイムゾーンに存在しません。'],
  ['请至少保留一个学习时段。','Keep at least one study interval.','学習時間帯を1つ以上残してください。'], ['结束时间必须晚于开始时间。','End time must be after start time.','終了時刻は開始時刻より後にしてください。'],
  ['请按时间顺序填写，时段不能重叠。','Enter intervals in chronological order without overlaps.','時間帯が重ならないよう、時刻順に入力してください。'],
  ['不能补录尚未发生的学习时段。','You cannot log future study time.','未来の学習時間は記録できません。'], ['计划或类别已变更，请重新选择。','The plan or category has changed. Select it again.','計画またはカテゴリーが変更されました。選び直してください。'],
  ['关联任务已变更，请重新选择。','The linked task has changed. Select it again.','関連タスクが変更されました。選び直してください。'], ['这条记录已变更，请关闭并重新打开。','This record has changed. Close and reopen it.','記録が変更されました。閉じて開き直してください。'],
  ['无法保存记录。','Could not save the record.','記録を保存できませんでした。'], ['保存失败','Save failed','保存できませんでした'],
  ['请关闭其他学习空间标签页后刷新','Close the other Learning Space tabs, then refresh','他の学習スペースのタブを閉じてから再読み込みしてください'],
  ['全部计划','All plans','すべての計画'], ['全部类别','All categories','すべてのカテゴリー'], ['查看日期','View date','表示日'],
  ['无法删除记录。','Could not delete the record.','記録を削除できませんでした。'], ['这条记录已变更，请重新查看。','This record has changed. Open it again.','記録が変更されました。開き直してください。'],
  ['已完成','Completed','完了'], ['未完成','Incomplete','未完了'],
  ['学习空间无法打开本地数据库。请检查浏览器存储权限后刷新；不会用临时数据替代你的记录。','Learning Space could not open local storage. Check browser storage permissions and reload. Your records will not be replaced by temporary data.','ローカルデータベースを開けませんでした。ブラウザーの保存権限を確認して再読み込みしてください。記録が一時データに置き換わることはありません。'],
];
const bySource = new Map<string, Row>();
for (const row of copy) for (const value of row) if (!bySource.has(value)) bySource.set(value,row);
const lookup = (s:string,lang:Lang) => bySource.get(s)?.[column[lang]] ?? s;

const weekdays = '日一二三四五六';
const englishWeekdays = 'Sun Mon Tue Wed Thu Fri Sat'.split(' ');
const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const durationPattern = /^(?:(\d+) 小时(?: (\d+) 分钟)?|(\d+) 分钟|(\d+) 秒)$/;
function duration(s:string, lang:Lang) {
  const m = durationPattern.exec(s); if (!m || lang==='zh') return s;
  const en = lang === 'en';
  return (m[1] ? m[1]+(en?' h':'時間'):'') + (m[2] ? (en?' ':'')+m[2]+(en?' min':'分'):'') + (m[3] ? m[3]+(en?' min':'分'):'') + (m[4] ? m[4]+(en?' s':'秒'):'');
}
function translate(s:string, el:Element, lang:Lang):string {
  const en = lang==='en'; let m:RegExpExecArray|null;
  // Never substitute inside a record name or note. These older analytics templates
  // mix user data and UI in one text node: translate only their fixed edge(s).
  if (el.matches('.an-list li > div > span') && (m=/^(已完成|未完成)　([\s\S]*)$/.exec(s)))
    return lang==='zh'?s:`${lookup(m[1],lang)}　${m[2]}`;
  if (el.matches('.an-list li > div > small') && el.parentElement?.firstElementChild?.tagName==='B') {
    if (lang==='zh') return s;
    if (el.previousElementSibling?.tagName==='B') return s.replace(/ · (\d+) 个时段$/,(_,n)=>` · ${n}${en?(n==='1'?' interval':' intervals'):'区間'}`);
    return s.replaceAll(' 至 ',en?' to ':' ～ ').replaceAll('；','; ');
  }
  if (el.matches('.an-note') && (m=/^([\s\S]*)：实际 ([\d 小时分钟秒]+)，计划 ([\d 小时分钟秒]+)。$/.exec(s)))
    return lang==='zh'?s:`${m[1]}${en?': actual ':'：実績 '}${duration(m[2],lang)}${en?', planned ':'、予定 '}${duration(m[3],lang)}`;
  if (el.matches('.an-arc title') && (m=/^([\s\S]*)：([\d 小时分钟秒]+)（([\d.]+%)）$/.exec(s)))
    return lang==='zh'?s:`${m[1]}${en?': ':'：'}${duration(m[2],lang)} (${m[3]})`;
  if (el.matches('nav a[href="#plans"]') && s==='计划') return en?'Plans':lang==='ja'?'計画':s;
  if (el.matches('.an-weekday')) {const i=weekdays.indexOf(s); if(s.length===1 && i>=0 && en)return englishWeekdays[i];}
  if (el.id==='message' && s.startsWith('未能保存或读取数据：')) {
    const detail=s.slice('未能保存或读取数据：'.length);
    return (en?'Could not save or read data: ':lang==='ja'?'データを保存または読み込みできませんでした：':'未能保存或读取数据：')+lookup(detail,lang);
  }
  if (bySource.has(s)) return lookup(s,lang);
  if (['planned','learned','goal-progress'].includes(el.id) && !en) {
    return s.replace(/(\d+) h /g,lang==='ja'?'$1時間':'$1 小时 ').replace(/(\d+) min/g,lang==='ja'?'$1分':'$1 分钟').replace(/(\d+) s/g,lang==='ja'?'$1秒':'$1 秒');
  }
  if (lang==='zh') return s;
  if ((m=/^(\d{4}-\d\d-\d\d)，学习 (.+)，完成 (\d+) 项任务$/.exec(s))) return en?`${m[1]}: studied ${duration(m[2],lang)}, ${m[3]} tasks completed`:`${m[1]}：学習 ${duration(m[2],lang)}、完了タスク ${m[3]}件`;
  if ((m=/^(\d{4}-\d\d-\d\d) 至 (\d{4}-\d\d-\d\d)(?:：实际 (.+)，计划 (.+))?$/.exec(s))) return m[1]+(en?' to ':' ～ ')+m[2]+(m[3]?(en?': actual ':'：実績 ')+duration(m[3],lang)+(en?', planned ':'、予定 ')+duration(m[4],lang):'');
  if ((m=/^学习 (.+)　计划 (.+)　完成 (\d+\/\d+) 项任务(?:（(\d+%)）)?$/.exec(s))) return (en?'Studied ':'学習 ')+duration(m[1],lang)+(en?' · Planned ':'・予定 ')+duration(m[2],lang)+(en?' · Tasks completed ':'・完了タスク ')+m[3]+(m[4]?` (${m[4]})`:'');
  if ((m=/^(实际|计划) ([\d 小时分钟秒]+)$/.exec(s))) return `${lookup(m[1],lang)} ${duration(m[2],lang)}`;
  if ((m=/^(多于|少于)计划 ([\d 小时分钟秒]+)$/.exec(s))) return duration(m[2],lang)+(en?(m[1]==='多于'?' over plan':' under plan'):(m[1]==='多于'?' 超過':' 不足'));
  if ((m=/^(\d+) 天$/.exec(s))) return m[1]+(en?(m[1]==='1'?' day':' days'):'日');
  if ((m=/^(\d{4}) 年$/.exec(s))) return m[1]+(en?'':'年');
  if (en && (m=/^(\d{1,2})月$/.exec(s))) return months[+m[1]-1]??s;
  return duration(s,lang);
}

// Fully localized by their own renderers, or contain user-controlled text.
const excluded = [
  '[data-no-i18n]', '[contenteditable]:not([contenteditable="false"])', 'script','style','noscript','template',
  'option:not([value])', '#chosen option', '.brand', '#tasks','#timer','.lt-module','.tm-focus',
  'main[data-view="plans"] #content','main[data-view="settings"] #content',
  '.an-legend button > span','.an-list li > div > b','.an-list li > div:has(>span) > small',
  '.an-view select:is([data-field="cat"],[data-field="plan"]) option:not([value=""])',
  '.an-dialog select:is([data-field="cat"],[data-field="plan"],[name="task"]) option:not([value=""])',
].join(',');
type Saved = { source:string; shown:string };
const originals = new WeakMap<Text,Saved>();
const attributes = new WeakMap<Element,Map<string,Saved>>();
const attrs = ['aria-label','title','placeholder'] as const;
function localized(value:string, prev:Saved|undefined, el:Element, lang:Lang):Saved {
  const source = prev?.shown===value ? prev.source : value;
  const middle = source.trim();
  const shown = middle ? source.replace(middle,()=>translate(middle,el,lang)) : source;
  return {source,shown};
}
function attribute(el:Element, attr:string, lang:Lang) {
  const value=el.getAttribute(attr); if(value===null)return;
  const map=attributes.get(el), next=localized(value,map?.get(attr),el,lang);
  if(next.shown!==value) el.setAttribute(attr,next.shown);
  if(map || next.shown!==next.source){const saved=map??new Map();saved.set(attr,next);if(!map)attributes.set(el,saved);}
}
function walk(node:Node,lang:Lang) {
  if(node.nodeType===Node.TEXT_NODE){
    const t=node as Text, el=t.parentElement; if(!el || el.localName==='textarea' || !t.data.trim())return;
    const next=localized(t.data,originals.get(t),el,lang);
    if(next.shown!==t.data)t.data=next.shown;
    if(next.shown!==next.source)originals.set(t,next);else originals.delete(t);
  }else if(node.nodeType===Node.ELEMENT_NODE){
    const el=node as Element; if(el.matches(excluded))return;
    for(const attr of attrs)attribute(el,attr,lang);
    if(el.localName!=='textarea')for(const child of el.childNodes)walk(child,lang);
  }
}
// Only analytics repaints in-place outside main.render(); shell errors arrive
// asynchronously. Do not subscribe to 500 ms timer ticks or the whole document.
const observers=new WeakMap<HTMLElement,MutationObserver>();
export function localize(root:HTMLElement,ctx:Context):void {
  observers.get(root)?.disconnect();
  const lang=ctx.state.prefs.lang;
  if(root.closest(excluded))return;
  if(root===root.ownerDocument.body){
    const doc=root.ownerDocument;
    const title={zh:'Learning Space · 学习空间',en:'Learning Space',ja:'Learning Space · 学習スペース'}[lang];
    if(doc.title!==title)doc.title=title;
  }
  walk(root,lang);
  const targets='#learned,#goal-progress,#graphs,main[data-view="history"] #content,#message,.an-view,.an-dialog';
  const hosts:Element[]=[];
  for(const el of [root,...root.querySelectorAll(targets)]) if(el.matches(targets)&&!hosts.some(h=>h.contains(el)))hosts.push(el);
  if(!hosts.length)return;
  const observer = new MutationObserver(records=>{
    const added=new Set<Node>();
    for(const r of records){
      if(r.type==='attributes') {const el=r.target as Element;if(!el.closest(excluded))attribute(el,r.attributeName!,lang);}
      else if(r.type==='characterData')added.add(r.target); else for(const n of r.addedNodes)added.add(n);
    }
    for(const n of added){const parent=n.parentElement;
      if(!parent||!root.contains(n)||parent.closest(excluded)) continue;
      // A freshly inserted ancestor already covers its descendants.
      let p:Node|null=parent;while(p&&!added.has(p))p=p.parentNode;
      if(!p)walk(n,lang);
    }
  });
  for(const host of hosts) observer.observe(host,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:[...attrs]});
  observers.set(root,observer);
}
