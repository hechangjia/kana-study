import type { Context, Resource } from './model';
import { words, el, button, modal } from './library-controls';
import { safeResourceUrl, typeLabel } from './library-data';

export function resourceDescription(ctx: Context, r: Resource) {
  const w = words(ctx), info = el('div', 'lib-description');
  const progress = el('progress');
  progress.max = 100;
  progress.value = r.progress;
  progress.setAttribute('aria-label', w('Progress', '进度', '進捗'));
  const line = el('div', 'lib-meta');
  line.append(el('span', '', typeLabel(r.type, w)), progress, el('span', '', `${r.progress}%`));
  if (r.favorite) line.append(el('span', '', w('★ Favorite', '★ 已收藏', '★ お気に入り')));
  info.append(line);
  if (r.notes) info.append(el('p', 'lib-notes', r.notes));
  if (r.tags.length) {
    const tags = el('ul', 'lib-tags');
    tags.setAttribute('aria-label', w('Tags', '标签', 'タグ'));
    for (const tag of r.tags) tags.append(el('li', '', tag));
    info.append(tags);
  }
  return info;
}
export function resourceLink(ctx: Context, r: Resource) {
  const href = safeResourceUrl(r.url);
  if (!href) return button(r.title, () => modal(ctx, r.title, [resourceDescription(ctx, r)]));
  const a = el('a', '', r.title);
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}
