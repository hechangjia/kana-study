/* Same-tab handoff. Standalone kana practice does not read or write Learning Space. */
window.KanaTaskRound = function () {
  const id = location.hash.match(/^#practice=([\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})$/i)?.[1];
  if (!id) return null;
  const key = 'learning-space.practice.' + id, box = document.getElementById('linked-round');
  let ticket;
  try { ticket = JSON.parse(sessionStorage.getItem(key)); } catch { /* ordinary practice still works */ }
  if (!ticket?.target || typeof ticket.name !== 'string') return null;
  const save = document.getElementById('attach-round'), cancel = document.getElementById('discard-round');
  const status = document.getElementById('round-status');
  box.hidden = false;document.getElementById('round-name').textContent = '任务：' + ticket.name;
  const home = new URL(location.pathname.endsWith('/kana.html')?'./':'./space/',location.href).href;
  function write(){try {sessionStorage.setItem(key,JSON.stringify(ticket));return true} catch {status.textContent='无法保存本轮成绩，请检查浏览器存储权限。';return false}}
  window.addEventListener('pageshow',()=>{try{if(!sessionStorage.getItem(key)){box.hidden=true;save.disabled=true;ticket=null}}catch{}});
  save.onclick = () => {if(!ticket.draft?.total)return;const {mode,total,correct,helped,skipped}=ticket.draft;ticket.result={mode,total,correct,helped,skipped};ticket.at=Date.now();if(write())location.assign(home+'#practice='+id)};
  cancel.onclick = () => {try{sessionStorage.removeItem(key)}catch{}location.assign(home+'#today')};
  return {restore(mode){const d=ticket.draft;if(!d||d.mode!==mode||![d.total,d.correct,d.helped,d.skipped,d.streak].every(n=>Number.isSafeInteger(n)&&n>=0)||d.total!==d.correct+d.helped+d.skipped)return null;const {total,correct,helped,skipped,streak}=d;return {total,correct,helped,skipped,streak}},update(stats,mode){if(!ticket)return;ticket.draft={...stats,mode};save.disabled=!stats.total;write()}};
};
