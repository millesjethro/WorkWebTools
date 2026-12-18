// RTS client: Cisive - IQ
//
// RULES (when "Cisive - IQ" is picked in the popup's Client box; RTS then runs only these rules plus the
// screenshot stats and screenshot table checks, and warns if the report's subheader names another client)
//  Networks (Google networks are exempt)
//   1. A Public / Private switch sits right of the Profile Summary help icon. Public is the default. The choice is saved
//      per network of each case, and the popup's Clear Data clears it for the other cases.
//   2. When a network is Private, its Profile Summary must contain:
//      "At this time this account is private, and nothing from the pre-selected categories was found."
//      (capitals, extra spaces, curly or straight apostrophes and the final period do not matter). If it is missing the
//      summary is marked red.
//
// Each client file registers itself in RTS_CLIENTS. content.js calls the hooks of the client picked in the popup with `rts`, the toolkit content.js passes in (paint, wrapText, rangeChecks, bodiesOf, ...).
(globalThis.RTS_CLIENTS = globalThis.RTS_CLIENTS || {}).cisive_iq = (() => {
  const NAME = 'Cisive - IQ';
  const COLOR = 'red';
  const PRIVATE_LINE = 'At this time this account is private, and nothing from the pre-selected categories was found.';
  // chrome.storage.local "privacy:<caseId>" -> { "/webform/<caseId>/networks/<id>": "private" }
  const cache = new Map();          // caseId -> saved map (null while loading)

  function load(rts, id) {
    if (cache.has(id)) return !!cache.get(id);
    cache.set(id, null);
    chrome.storage.local.get('privacy:' + id)
      .then(v => cache.set(id, v['privacy:' + id] || {}))
      .catch(() => cache.set(id, {}))
      .finally(() => rts.rerun());
    return false;
  }

  async function save(rts, id, path, isPrivate) {
    const map = { ...(cache.get(id) || {}) };
    if (isPrivate) map[path] = 'private'; else delete map[path];
    cache.set(id, map);
    rts.rerun();
    try {
      if (Object.keys(map).length) await chrome.storage.local.set({ ['privacy:' + id]: map });
      else await chrome.storage.local.remove('privacy:' + id);
    } catch { /* kept for this page; saved again on the next change */ }
  }

  const isPrivateNow = rts => {
    const id = rts.caseId();
    return !!id && load(rts, id) && cache.get(id)[rts.networkPath()] === 'private';
  };

  return {
    names: [NAME],
    check: 'cisivePrivate',                               // can be switched off per mode with checks: { cisivePrivate: false }
    uiSelector: '.smrb-privacy',                          // RTS ignores page changes made by this client's own UI

    // Rule 2
    network(rts, { google, summaries }) {
      if (google || !isPrivateNow(rts)) return;
      const summary = summaries[0];
      if (!summary) return;
      const clean = t => rts.norm(t).replace(/[‘’]/g, "'").replace(/\.$/, '');
      if (clean(rts.textOf(summary)).includes(clean(PRIVATE_LINE))) return;
      rts.where('Profile summary');
      rts.paint(rts.bodiesOf(summary)[0], COLOR, `${NAME}: a private account needs the private-account line`, PRIVATE_LINE);
    },

    // Rule 1. Called on every page change (the site rebuilds the Profile Summary when you change network), so the switch
    // comes straight back. `active` is false when this client is not the one picked in the popup: the switch is removed.
    ui(rts, active) {
      const summary = active && rts.pageType() === 'networks' && !rts.isGoogleNetwork() ? rts.scanned('profile_summary')[0] : null;
      const group = summary && (summary.querySelector(':scope > div:first-child > div:first-child') || summary.querySelector('h3')?.parentElement);
      document.querySelectorAll('.smrb-privacy').forEach(t => { if (!group || t.parentElement !== group) t.remove(); });
      if (!group) return;
      const id = rts.caseId();
      if (!id || !load(rts, id)) return;
      const path = rts.networkPath();
      const isPrivate = cache.get(id)[path] === 'private';
      let toggle = group.querySelector(':scope > .smrb-privacy');
      if (!toggle) {
        toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.title = `${NAME}: click to switch between Public and Private`;
        toggle.innerHTML = '<span class="smrb-privacy-opt">Public</span><span class="smrb-privacy-opt">Private</span>';
        toggle.addEventListener('click', event => {
          event.preventDefault();
          event.stopPropagation();
          save(rts, toggle.dataset.case, toggle.dataset.path, toggle.getAttribute('aria-pressed') !== 'true');
        });
        const help = group.querySelector(':scope > .tooltip-container');
        if (help) help.after(toggle); else group.append(toggle);
      }
      const cls = 'smrb-privacy' + (isPrivate ? ' smrb-privacy-private' : '');
      if (toggle.className !== cls) toggle.className = cls;
      if (toggle.getAttribute('aria-pressed') !== String(isPrivate)) toggle.setAttribute('aria-pressed', String(isPrivate));
      if (toggle.dataset.case !== id) toggle.dataset.case = id;
      if (toggle.dataset.path !== path) toggle.dataset.path = path;
    },
  };
})();
