// The popup never scans. It only shows what content.js saved from case pages.
const statusEl = document.getElementById('status');
const listEl = document.getElementById('list');
let shown = null;
let builderTab = null;
// Page types picked in the table, per case and network: { [caseId]: { [networkId]: 'fan page' } }.
// Kept apart from the scans so a rescan never undoes a pick.
let pageTypes = {};
const PAGE_TYPES = ['personal page', 'band page', 'fan page', 'organizational page', 'business page'];
// A network whose Profile Summary names a page (or a business / website) is a page; Google is not.
const isPage = (r) => !/^google\b/i.test(r.network || '') && /business|page\b|website/i.test(r.finding || '');
// The type the Summary Builder would guess from the summary: the one named there, else business page.
const guessType = (r) => PAGE_TYPES.find((t) => new RegExp('\\b' + t.split(' ')[0].slice(0, 7), 'i').test(r.finding || '')) || 'business page';
const pickedType = (caseId, r) => {
  const t = (pageTypes[caseId] || {})[r.networkId];
  return PAGE_TYPES.includes(t) ? t : '';
};
const pick = document.getElementById('pick');
const BUILDER = [
  /^https:\/\/workwebtools\.kyototools\.workers\.dev\/ap-adi-summary-builder\//,
  /^https:\/\/millesjethro\.github\.io\/workwebtools\/ap-adi-summary-builder\//i
];
const isBuilder = (url) => !!url && BUILDER.some((re) => re.test(url));

// One row per kept network, with its Profile Summary details merged in.
function rows(data) {
  const details = data.details || {};
  return (data.networks || []).map((n) => {
    const d = details[n.networkId] || null;
    const r = {
      category: n.category,
      network: n.label,
      matchStatus: n.status,
      mark: n.mark,
      finding: d ? d.finding : '',
      findingLine: d ? d.findingLine : '',
      identifiers: d ? d.identifiers : '',
      identifiersHtml: d ? d.identifiersHtml : '',
      links: d ? d.links : [],
      matches: d ? d.matches || [] : [],
      profileUrl: d ? d.profileUrl || '' : '',
      networkId: n.networkId,
      url: n.url,
      summaryOpened: !!d
    };
    // pageType: the page type for a page, picked in the table or guessed from its summary
    if (isPage(r)) r.pageType = pickedType(data.caseId, r) || guessType(r);
    return r;
  });
}

// The Relatives and Associates read from the case's Profile Information page,
// or null when that page has not been opened.
function relatives(data) {
  const r = data && data.relatives;
  return r ? { count: r.count, list: r.list || [] } : null;
}

// The columns a network can fill: Match (its status on the case page),
// Identifiers (from its Profile Summary) and Url (from its Profile Link box).
function columns(r) {
  return [
    ['Match', !!r.matchStatus],
    ['Identifiers', !!(r.identifiers || '').trim()],
    ['Url', !!(r.profileUrl || '').trim()]
  ];
}

function render(data) {
  if (!data || (!data.networks?.length && !data.relatives)) { listEl.innerHTML = ''; return; }
  let html = relHtml(data);
  if (!data.networks?.length) { listEl.innerHTML = html; return; }
  html += '<div class="scroll"><table><tr><th>Network</th><th>Status</th></tr>';
  for (const r of rows(data)) {
    const cols = columns(r), filled = cols.filter((c) => c[1]).map((c) => c[0]);
    const dot = r.mark === 'yellow' ? '<span class="dot ylw">●</span>' : '<span class="dot yes">●</span>';
    let status;
    if (filled.length === cols.length) status = '<span class="done">Complete</span>';
    else status = `<span class="part">${filled.length} column${filled.length === 1 ? '' : 's'}</span><small>${esc(filled.join(', '))}` +
      (r.summaryOpened ? '' : ` · <a href="${esc(r.url)}" target="_blank">open page</a>`) + '</small>';
    html += `<tr title="${esc(r.matchStatus)}"><td>${dot}${esc(r.network)}${profileLink(r.profileUrl)}<small>${esc(r.matchStatus)}${typePicker(data.caseId, r)}</small></td><td>${status}</td></tr>`;
  }
  listEl.innerHTML = html + '</table></div>';
}

// Pages: a small picker for the kind of page, since the case site calls most of them
// business pages. The pick is saved and goes to the Summary Builder with Send or Copy.
function typePicker(caseId, r) {
  if (!r.pageType) return '';
  const picked = !!pickedType(caseId, r);
  return ` · <select class="ptype${picked ? ' picked' : ''}" data-net="${esc(r.networkId)}" aria-label="Page type for ${esc(r.network)}">` +
    PAGE_TYPES.map((t) => `<option value="${esc(t)}"${t === r.pageType ? ' selected' : ''}>${esc(t[0].toUpperCase() + t.slice(1))}</option>`).join('') + '</select>';
}

listEl.addEventListener('change', async (ev) => {
  const sel = ev.target.closest('select.ptype');
  if (!sel || !shown) return;
  const { pageTypes: saved = {} } = await chrome.storage.local.get('pageTypes');
  const forCase = saved[shown.caseId] || (saved[shown.caseId] = {});
  forCase[sel.dataset.net] = sel.value;
  pageTypes = saved;
  await chrome.storage.local.set({ pageTypes });
  sel.classList.add('picked');
});

// One line for the relatives: how many, with each name linked to its profile,
// or a link to open the Profile Information page when it has not been read yet.
function relHtml(data) {
  const r = data.relatives;
  if (!r) {
    const url = `https://next.socialmediareportbuilder.com/webform/${encodeURIComponent(data.caseId)}/profile_information`;
    return `<div class="rels">Relatives: <span class="part">not read yet</span> · <a href="${esc(url)}" target="_blank">open Profile Information</a></div>`;
  }
  const list = r.list || [];
  if (!list.length) return `<div class="rels">Relatives: <span class="done">none found</span></div>`;
  const names = list.map((p) => (/^https?:\/\//i.test(p.url || '') ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.name)}</a>` : esc(p.name)) +
    (p.connection ? ` <small>(${esc(p.connection)})</small>` : ''));
  const short = r.count && r.count !== list.length ? ` <span class="part">(page says ${esc(r.count)})</span>` : '';
  return `<div class="rels">Relatives: <b>${list.length}</b>${short} · ${names.join(', ')}</div>`;
}

// A small person-in-a-circle icon beside the network name that opens its Profile URL.
const PERSON_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">' +
  '<circle cx="12" cy="12" r="10.5" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
  '<circle cx="12" cy="9.5" r="3.3" fill="currentColor"/>' +
  '<path d="M5.6 18.6c1.3-2.6 3.7-4 6.4-4s5.1 1.4 6.4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
function profileLink(url) {
  url = String(url || '').trim();
  if (!/^https?:\/\//i.test(url)) return '';
  return `<a class="profile" href="${esc(url)}" target="_blank" rel="noopener" title="Open profile: ${esc(url)}" aria-label="Open profile">${PERSON_ICON}</a>`;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

async function load() {
  const got = await chrome.storage.local.get(['scans', 'lastScan', 'pageTypes']);
  const { scans = {}, lastScan } = got;
  pageTypes = got.pageTypes || {};
  // If the open tab is one of a case's pages, show that case; otherwise the most recent scan.
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const m = tab?.url && new URL(tab.url).pathname.match(/^\/webform\/(\d+)(\/.*)?$/);
  const onCase = m && tab.url.startsWith('https://next.socialmediareportbuilder.com/');
  shown = (onCase && scans[m[1]]) || lastScan || null;

  // On the AP / ADI Summary Builder: Send replaces Copy as JSON, with a choice of case.
  builderTab = isBuilder(tab?.url) ? tab : null;
  document.getElementById('send').hidden = !builderTab;
  document.getElementById('copy').hidden = !!builderTab;
  const all = Object.values(scans).filter((x) => x && (x.networks || x.relatives))
    .sort((a, b) => String(b.scannedAt || '').localeCompare(String(a.scannedAt || '')));
  pick.hidden = !builderTab || !all.length;
  pick.innerHTML = all.map((x) => `<option value="${esc(x.caseId)}"${shown && x.caseId === shown.caseId ? ' selected' : ''}>${esc(x.caseId)}${x.subject ? ' - ' + esc(x.subject) : ''}</option>`).join('');
  pick.onchange = () => { shown = scans[pick.value] || shown; showCase(); };
  showCase();
}

function showCase() {
  if (!shown || !shown.networks) {
    statusEl.textContent = 'Nothing saved yet. Open a case (…/webform/{Case_Number}) and it will be scanned automatically.';
    shown = null;
  } else {
    const all = rows(shown);
    const done = all.filter((r) => columns(r).every((c) => c[1])).length;
    const rel = shown.relatives ? `, ${(shown.relatives.list || []).length} relatives` : '';
    statusEl.textContent = `Case ${shown.caseId}: ${all.length} networks, ${done} complete${rel}.`;
  }
  render(shown);
}

document.getElementById('send').addEventListener('click', async () => {
  if (!shown) { statusEl.textContent = 'Nothing saved yet.'; return; }
  const out = { caseId: shown.caseId, subject: shown.subject, networks: rows(shown), relatives: relatives(shown) };
  try {
    const res = await chrome.tabs.sendMessage(builderTab.id, { type: 'network-transfer:send', scan: out });
    statusEl.textContent = res && res.ok ? `Sent ${shown.caseId}${shown.subject ? ' - ' + shown.subject : ''} to the Summary Builder as a new report.` : 'The Summary Builder did not answer. Reload it and try again.';
  } catch {
    statusEl.textContent = 'The Summary Builder did not answer. Reload it and try again.';
  }
});

document.getElementById('copy').addEventListener('click', async () => {
  if (!shown) { statusEl.textContent = 'Nothing saved yet.'; return; }
  const out = { caseId: shown.caseId, subject: shown.subject, networks: rows(shown), relatives: relatives(shown) };
  await navigator.clipboard.writeText(JSON.stringify(out, null, 2));
  statusEl.textContent = 'Copied to clipboard.';
});

document.getElementById('clear').addEventListener('click', async () => {
  await chrome.storage.local.remove(['scans', 'lastScan', 'pageTypes']);
  pageTypes = {};
  shown = null;
  statusEl.textContent = 'Cleared.';
  render(null);
});

load();
