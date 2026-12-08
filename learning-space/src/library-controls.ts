// Shared by the library and task panels; dialogs survive store redraws.
import type { Context, State } from './model';

export type Text = (en: string, zh: string, ja: string) => string;
export const words =
  (ctx: Context): Text =>
  (en, zh, ja) =>
    ({ en, zh, ja })[ctx.state.prefs.lang] ?? en;
export const uid = () => crypto.randomUUID();
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}
export function button(label: string, click: () => void, cls = '') {
  const b = el('button', cls, label);
  b.type = 'button';
  b.addEventListener('click', click);
  return b;
}
export function input(type: string, value = '') {
  const i = el('input');
  i.type = type;
  i.value = value;
  return i;
}
export function field(label: string, control: HTMLElement) {
  const l = el('label', 'lt-field');
  l.append(el('span', '', label), control);
  return l;
}
export function panel(root: HTMLElement, name: string) {
  const p = el('section', 'lt-module ' + name);
  p.dataset.noI18n = '';
  root.replaceChildren(p);
  return p;
}
// Locate the same control after the shell swaps rows. Never steal focus from another panel.
export function rememberFocus(host: HTMLElement) {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !host.contains(active)) return () => {};
  const scope = active.closest<HTMLElement>('[data-id]') ?? host;
  const selector = 'button,input,select,summary,a,textarea';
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
export function modal(
  ctx: Context,
  title: string,
  fields: HTMLElement[],
  submit?: string,
  save?: () => Promise<void>,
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
  const cancel = button(save ? w('Cancel', '取消', 'キャンセル') : w('Close', '关闭', '閉じる'), () => d.close());
  const ok = el('button', 'lt-primary', submit);
  ok.type = 'submit';
  const footer = el('footer', 'lt-actions');
  footer.append(cancel);
  if (save) footer.append(ok);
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
    if (busy || !save) return;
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
export function confirmRemove(ctx: Context, name: string, fn: (s: State) => void) {
  const w = words(ctx);
  modal(
    ctx,
    w('Delete', '删除', '削除') + ' “' + name + '”?',
    [el('p', '', w('This cannot be undone.', '删除后无法撤销。', 'この操作は取り消せません。'))],
    w('Delete', '删除', '削除'),
    () => ctx.mutate(fn),
  );
}
