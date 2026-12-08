import type { Context, Resource } from './model';
import { button, confirmRemove, el, field, input, modal, panel, rememberFocus, uid, words, type Text } from './library-controls';
import { deleteResource, saveResource, typeLabel, typeNames } from './library-data';
import { resourceDescription, resourceLink } from './library-links';
import './tasks.css';
import './library.css';

const addLabel = (w: Text) => w('Add resource', '添加资源', '資料を追加');
function typeSelect(w: Text, all = false) {
  const s = el('select');
  if (all) s.append(new Option(w('All types', '所有类型', 'すべての種類'), ''));
  for (const key of Object.keys(typeNames)) s.append(new Option(typeLabel(key, w), key));
  return s;
}
function editor(ctx: Context, before?: Resource, shortcut?: {title: string; url: string}) {
  const w = words(ctx), original = before && structuredClone(before), planId = ctx.state.prefs.planId;
  const title = input('text', before?.title ?? shortcut?.title), url = input('url', before?.url ?? shortcut?.url);
  title.name = 'title'; title.maxLength = 300; title.required = true;
  url.name = 'url'; url.maxLength = 4000; url.placeholder = 'https://…';
  const type = typeSelect(w); type.name = 'type'; type.value = before?.type ?? (shortcut ? 'website' : 'book');
  const notes = el('textarea'); notes.name = 'notes'; notes.maxLength = 12000; notes.rows = 3; notes.value = before?.notes ?? '';
  const tags = el('textarea'); tags.name = 'tags'; tags.rows = 2; tags.value = before?.tags.join('\n') ?? '';
  const progress = input('number', String(before?.progress ?? 0));
  progress.name = 'progress'; progress.min = '0'; progress.max = '100'; progress.step = '1'; progress.required = true;
  const favorite = input('checkbox'); favorite.name = 'favorite'; favorite.checked = before?.favorite ?? false;
  const favoriteLabel = el('label', 'lib-check'); favoriteLabel.append(favorite, w('Favorite', '收藏', 'お気に入り'));
  const fields = [
    field(w('Title', '标题', 'タイトル'), title), field(w('Type', '类型', '種類'), type),
    field(w('URL (optional)', '网址（可留空）', 'URL（任意）'), url), field(w('Notes', '备注', 'メモ'), notes),
    field(w('Tags · one per line', '标签 · 每行一个', 'タグ（1行に1件）'), tags),
    field(w('Progress (%)', '进度（%）', '進捗（%）'), progress), favoriteLabel,
  ];
  modal(ctx, before ? w('Edit resource', '编辑资源', '資料を編集') : addLabel(w), fields, w('Save', '保存', '保存'), async () => {
    const r: Resource = {id: original?.id ?? uid(), planId, title: title.value.trim(), url: url.value.trim(), type: type.value,
      notes: notes.value, tags: tags.value.split(/\r?\n/).map(t => t.trim()).filter(Boolean), progress: progress.valueAsNumber, favorite: favorite.checked};
    await ctx.mutate(s => saveResource(s, r, original, w));
  });
}
function shortcuts(ctx: Context) {
  const w = words(ctx), area = el('section', 'lib-shortcuts');
  area.append(el('h3', '', w('Practice shortcuts', '练习快捷入口', '練習へのショートカット')));
  // Vite serves just learning-space in dev. Published /space/ has the kana pages one level above it.
  const base = import.meta.env.DEV ? 'https://kana.662613.xyz/' : new URL('../', document.baseURI).href;
  for (const [title, path] of [[w('Kana notebook', '五十音手帖', '五十音手帖'), 'index.html'], [w('Kana reading drill', '假名认读练习', 'かな読み練習'), 'drill.html']]) {
    const url = new URL(path, base).href, row = el('div', 'lib-shortcut'), a = el('a', '', title);
    a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    const add = button(w('Add as resource', '添加为资源', '資料として追加'), () => editor(ctx, undefined, {title, url}));
    add.title = `${add.textContent}: ${title}`; row.append(a, add); area.append(row);
  }
  return area;
}
// Store redraws should not clear a user's query or leak it into another plan.
const views = new WeakMap<HTMLElement, {planId: string; query: string; type: string; favorites: boolean}>();
export function renderLibrary(root: HTMLElement, ctx: Context): void {
  const restore = rememberFocus(root), w = words(ctx), planId = ctx.state.prefs.planId;
  const ui = panel(root, 'lib-panel'), previous = views.get(root);
  const view = previous?.planId === planId ? previous : {planId, query: '', type: '', favorites: false};
  views.set(root, view);
  const header = el('header', 'lt-heading');
  header.append(el('h2', '', w('Resource library', '资源库', '資料ライブラリ')), button(addLabel(w), () => editor(ctx), 'lt-primary'));
  const controls = el('div', 'lib-filters'), search = input('search', view.query), types = typeSelect(w, true), fav = input('checkbox');
  types.value = view.type; fav.checked = view.favorites;
  const favLabel = el('label', 'lib-check'); favLabel.append(fav, w('Favorites only', '仅看收藏', 'お気に入りのみ'));
  controls.append(field(w('Search title, notes or tags', '搜索标题、备注或标签', 'タイトル・メモ・タグを検索'), search), field(w('Type', '类型', '種類'), types), favLabel);
  const count = el('p', 'lib-count'); count.setAttribute('role', 'status');
  const list = el('ul', 'lib-list'), empty = el('p', 'lt-empty');
  ui.append(header, controls, count, list, empty, shortcuts(ctx));
  const resources = ctx.state.resources.filter(r => r.planId === planId);
  function showResults() {
    view.query = search.value; view.type = types.value; view.favorites = fav.checked;
    const q = view.query.trim().toLowerCase();
    const rows = resources.filter(r => (!view.type || r.type === view.type) && (!view.favorites || r.favorite) && [r.title,r.notes,...r.tags].some(t => t.toLowerCase().includes(q)));
    count.textContent = w(`${rows.length} of ${resources.length} resources`, `资源：${rows.length} / ${resources.length}`, `資料：${resources.length}件中${rows.length}件`);
    empty.hidden = !!rows.length;
    empty.textContent = resources.length ? w('No matching resources.', '没有匹配的资源。', '該当する資料はありません。') : w('No saved resources in this plan yet.', '此计划尚未保存资源。', 'このプランにはまだ資料がありません。');
    list.replaceChildren(...rows.map(r => {
      const item = el('li', 'lib-card'), heading = el('h3'), actions = el('div', 'lt-actions'); item.dataset.id = r.id;
      if (r.url) heading.append(resourceLink(ctx,r)); else heading.textContent = r.title;
      actions.append(button(w('Edit', '编辑', '編集'), () => editor(ctx,r)), button(w('Delete', '删除', '削除'), () => {
        const before = structuredClone(r); confirmRemove(ctx, r.title, s => deleteResource(s,before,w));
      }));
      item.append(heading, resourceDescription(ctx,r), actions); return item;
    }));
  }
  search.oninput = types.onchange = fav.onchange = showResults;
  showResults(); restore();
}
