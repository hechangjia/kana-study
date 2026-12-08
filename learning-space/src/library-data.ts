import type { Resource, State } from './model';
import type { Text } from './library-controls';

export const typeNames = {
  book: ['Book', '图书', '本'], textbook: ['Textbook', '教材', '教科書'],
  audiobook: ['Audiobook', '有声书', 'オーディオブック'], podcast: ['Podcast', '播客', 'ポッドキャスト'],
  anime: ['Anime', '动画', 'アニメ'], manga: ['Manga', '漫画', '漫画'], video: ['Video', '视频', '動画'],
  website: ['Website', '网站', 'ウェブサイト'], github: ['GitHub', 'GitHub', 'GitHub'], other: ['Other', '其他', 'その他'],
} satisfies Record<string, [string, string, string]>;
export const typeLabel = (type: string, w: Text) => w(...(Object.hasOwn(typeNames, type) ? typeNames[type as keyof typeof typeNames] : typeNames.other));

// Return the validated absolute spelling (no implicit base, credentials, or parser repairs).
// Empty means offline; null means invalid. Never assign an empty URL to an anchor.
export function safeResourceUrl(value: string): string | null {
  if (value === '') return '';
  if (value.length > 4000 || !/^https?:\/\/[^/\\\s?#]/i.test(value) || /[\u0000-\u0020\u007f\\]/.test(value)) return null;
  try {
    const u = new URL(value);
    return u.hostname && !u.username && !u.password ? value : null;
  } catch { return null; }
}
export function validateResource(r: Resource, w: Text) {
  if (!r.title.trim() || r.title.length > 300) throw Error(w('Enter a title of 1–300 characters.', '标题须为 1–300 个字符。', 'タイトルは1〜300文字で入力してください。'));
  if (safeResourceUrl(r.url) === null) throw Error(w('Leave the URL blank or enter an HTTP(S) URL without credentials (up to 4,000 characters).', '网址可留空，或输入不含登录信息的 HTTP(S) 网址（最多 4000 个字符）。', 'URLは空欄、または認証情報のないHTTP(S) URL（4000文字以内）にしてください。'));
  if (!Object.hasOwn(typeNames, r.type)) throw Error(w('Choose a resource type.', '请选择资源类型。', '資料の種類を選んでください。'));
  if (r.notes.length > 12000) throw Error(w('Notes can contain up to 12,000 characters.', '备注最多 12000 个字符。', 'メモは12000文字以内で入力してください。'));
  if (r.tags.length > 40 || new Set(r.tags).size !== r.tags.length || r.tags.some(t => !t.trim() || t.length > 100)) throw Error(w('Use up to 40 distinct tags of 1–100 characters each.', '最多 40 个不同标签，每个 1–100 个字符。', 'タグは各1〜100文字、重複なしで40件までです。'));
  if (!Number.isInteger(r.progress) || r.progress < 0 || r.progress > 100) throw Error(w('Enter a whole percentage from 0 to 100.', '进度须为 0–100 的整数。', '進捗は0〜100の整数で入力してください。'));
}
export function requireActivePlan(s: State, planId: string, w: Text) {
  if (s.prefs.planId !== planId || !s.plans.some(p => p.id === planId)) throw Error(w('The active plan changed. Reopen the editor.', '当前计划已更改，请重新打开。', '現在のプランが変わりました。開き直してください。'));
}
// Compare fields, not object identity or key order (backups may reorder object keys).
function sameResource(a: Resource, b: Resource) {
  return a.id === b.id && a.planId === b.planId && a.title === b.title && a.type === b.type && a.url === b.url && a.notes === b.notes && a.progress === b.progress && a.favorite === b.favorite && a.tags.length === b.tags.length && a.tags.every((t,i) => t === b.tags[i]);
}
function checkedIndex(s: State, r: Resource, before: Resource | undefined, w: Text) {
  requireActivePlan(s, r.planId, w);
  const index = s.resources.findIndex(x => x.id === r.id);
  if (before ? index < 0 || !sameResource(s.resources[index], before) : index >= 0) throw Error(w('This resource changed. Reopen it and try again.', '资源已更改，请重新打开后再试。', '資料が変更されました。開き直してください。'));
  return index;
}
export function saveResource(s: State, r: Resource, before: Resource | undefined, w: Text) {
  validateResource(r, w);
  const index = checkedIndex(s, r, before, w);
  if (index < 0) s.resources.push(r); else s.resources[index] = r;
}
export function deleteResource(s: State, before: Resource, w: Text) {
  const index = checkedIndex(s, before, before, w);
  s.resources.splice(index, 1);
  for (const task of s.tasks) if (task.resourceIds?.includes(before.id)) {
    task.resourceIds = task.resourceIds.filter(id => id !== before.id);
    if (!task.resourceIds.length) delete task.resourceIds;
  }
}
