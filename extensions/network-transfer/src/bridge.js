// Runs on the AP / ADI Summary Builder page of WorkWebTools.
// Sends the scans saved from Social Media Report Builder case pages to the page,
// so its "Fill from case" button can turn them into findings. Nothing is sent anywhere else.
(() => {
  function rows(scan) {
    const details = scan.details || {};
    return (scan.networks || []).map((n) => {
      const d = details[n.networkId] || null;
      return {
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
    });
  }

  async function send() {
    const { scans = {} } = await chrome.storage.local.get('scans');
    const list = Object.values(scans)
      .filter((s) => s && (s.networks || s.relatives))
      .sort((a, b) => String(b.scannedAt || '').localeCompare(String(a.scannedAt || '')))
      .map((s) => ({ caseId: s.caseId, subject: s.subject, scannedAt: s.scannedAt, networks: rows(s), relatives: s.relatives ? { count: s.relatives.count, list: s.relatives.list || [] } : null }));
    window.postMessage({ type: 'network-transfer:scans', scans: list }, location.origin);
  }

  window.addEventListener('message', (ev) => {
    if (ev.source === window && ev.data && ev.data.type === 'network-transfer:request') send();
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.scans) send();
  });
  // The popup's Send button: hand one case to the page, which fills its findings.
  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (!msg || msg.type !== 'network-transfer:send' || !msg.scan) return;
    window.postMessage({ type: 'network-transfer:fill', scan: msg.scan, fresh: true }, location.origin);
    reply({ ok: true });
  });
  send();
})();
