// Auto-scan: scans and saves on any page whose address starts with
// https://next.socialmediareportbuilder.com/webform/{Case_Number}
// (the case page and its sub-pages such as /networks/...),
// EXCEPT pages whose address ends with "/edit". Nothing else is scanned.
//
// - Every such page: the sidebar list of networks (green / yellow only).
// - Network pages (/webform/{Case_Number}/networks/{Network_ID}): that network's
//   Profile Summary (finding + identifiers), saved against its Network_ID.
// - The Profile Information page (/webform/{Case_Number}/profile_information):
//   its Relatives and Associates list (name, connection, profile link).
(() => {
  const CASE_URL = /^\/webform\/(\d+)(\/.*)?$/;
  const NETWORK_URL = /^\/webform\/(\d+)\/networks\/(\d+)\/?$/;
  const PROFILE_URL = /^\/webform\/(\d+)\/profile_information\/?$/;
  const EDIT_URL = /\/edit\/?$/;

  function isCasePage() {
    return location.origin === 'https://next.socialmediareportbuilder.com' &&
      CASE_URL.test(location.pathname) &&
      !EDIT_URL.test(location.pathname);
  }

  let timer = null;
  let lastSaved = '';

  async function scanAndSave() {
    if (!isCasePage()) return;
    const caseId = location.pathname.match(CASE_URL)[1];
    const { scans = {} } = await chrome.storage.local.get('scans');
    const saved = scans[caseId] || { caseId, details: {} };
    saved.details = saved.details || {};

    // Sidebar list (only once it has loaded).
    if (document.querySelector('div.collapse[id^="category"]')) {
      const result = scanNetworks();
      saved.subject = result.subject;
      saved.networks = result.networks;
      saved.scannedAt = result.scannedAt;
    }

    // Profile Summary of the network page that is open.
    const net = location.pathname.match(NETWORK_URL);
    if (net) {
      const summary = parseProfileSummary();
      if (summary) saved.details[net[2]] = { ...summary, savedAt: new Date().toISOString() };
    }

    // Relatives and Associates on the Profile Information page.
    if (PROFILE_URL.test(location.pathname)) {
      const rel = scanRelatives();
      if (rel) saved.relatives = { ...rel, savedAt: new Date().toISOString() };
    }

    if (!saved.networks && !saved.relatives) return; // nothing useful yet
    saved.networks = saved.networks || [];
    const key = JSON.stringify([saved.networks, saved.details, saved.relatives && [saved.relatives.count, saved.relatives.list]]);
    if (key === lastSaved) return; // nothing changed
    lastSaved = key;
    scans[caseId] = saved;
    await chrome.storage.local.set({ scans, lastScan: saved });
  }

  function schedule() {
    // At most one scan every half second, even while the page's clock ticks.
    if (timer) return;
    timer = setTimeout(() => { timer = null; scanAndSave(); }, 500);
  }

  // Rescan when the page changes (a network is added, a mark or summary changes)
  // and when the site moves between pages without a full reload.
  let lastPath = location.pathname;
  new MutationObserver(() => {
    if (location.pathname !== lastPath) {
      lastPath = location.pathname;
      lastSaved = '';
    }
    if (isCasePage()) schedule();
  }).observe(document.documentElement, {
    childList: true, subtree: true, characterData: true,
    attributes: true, attributeFilter: ['class', 'data-bs-original-title', 'href']
  });

  schedule();
})();
