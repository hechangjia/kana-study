export function download(body: string, format: 'json'|'csv', label: string, date = new Date()) {
  const url = URL.createObjectURL(new Blob([body], {type: format === 'json' ? 'application/json' : 'text/csv;charset=utf-8'}));
  const a = document.createElement('a'); a.href = url;
  a.download = `learning-space-${label}-${date.toISOString().replace(/[:.]/g,'-')}.${format}`;
  a.hidden = true; document.body.append(a);
  try { a.click(); } finally { a.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 60_000); }
}
