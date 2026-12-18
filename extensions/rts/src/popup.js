const modes = globalThis.RTS_MODES;
const list = document.getElementById('modes');
const status = document.getElementById('mode-status');
document.getElementById('ver').textContent = 'v' + chrome.runtime.getManifest().version;

const toggleDefaults = { enabled: true, googleMatch: true, relatedHighlightsOnTimeline: false };
chrome.storage.sync.get({ mode: 'bulk_rh', ...toggleDefaults }, values => {
  if (chrome.runtime.lastError) {
    status.textContent = 'Couldn’t load the report mode.';
    return;
  }

  for (const key of Object.keys(toggleDefaults)) {
    const toggle = document.getElementById(key);
    toggle.checked = values[key];
    toggle.disabled = false;
    toggle.addEventListener('change', async () => {
      const checked = toggle.checked;
      toggle.disabled = true;
      try {
        await chrome.storage.sync.set({ [key]: checked });
        status.textContent = '';
      } catch {
        toggle.checked = !checked;
        status.textContent = 'Couldn’t save the setting.';
      } finally {
        toggle.disabled = false;
      }
    });
  }

  let savedMode = Object.hasOwn(modes, values.mode) ? values.mode : 'bulk_rh';
  const radios = [];
  for (const [key, config] of Object.entries(modes).sort((a, b) => a[1].order - b[1].order)) {
    const label = document.createElement('label');
    label.className = 'mode';
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'mode';
    radio.value = key;
    radio.checked = key === savedMode;
    radios.push(radio);
    radio.addEventListener('change', async () => {
      radios.forEach(option => { option.disabled = true; });
      try {
        await chrome.storage.sync.set({ mode: key });
        savedMode = key;
        status.textContent = '';
      } catch {
        radios.find(option => option.value === savedMode).checked = true;
        status.textContent = 'Couldn’t save the report mode.';
      } finally {
        radios.forEach(option => { option.disabled = false; });
      }
    });

    const copy = document.createElement('span');
    copy.className = 'mode-copy';
    const title = document.createElement('strong');
    title.className = 'mode-title';
    title.textContent = config.label;
    const detail = document.createElement('span');
    detail.className = 'mode-detail';
    detail.textContent = config.description;
    copy.append(title, detail);
    label.append(radio, copy);
    list.append(label);
  }
});

const tabs = [...document.querySelectorAll('.popup-tabs [role="tab"]')];
function activateTab(selected) {
  for (const tab of tabs) {
    const active = tab === selected;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
  }
  selected.focus();
}
tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => activateTab(tab));
  tab.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs.at(-1) : tabs[1 - index];
    activateTab(next);
  });
});

document.querySelectorAll('.ignore-form').forEach(form => {
  const { storageKey } = form.dataset;
  const ignoreWords = form.querySelector('textarea');
  const ignoreSave = form.querySelector('button');
  const ignoreStatus = form.querySelector('[role="status"]');
  chrome.storage.sync.get({ [storageKey]: [] }, values => {
    if (chrome.runtime.lastError) {
      ignoreStatus.textContent = 'Couldn’t load ignored words.';
      return;
    }
    ignoreWords.value = values[storageKey].join('\n');
    ignoreWords.disabled = ignoreSave.disabled = false;
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (ignoreSave.disabled) return;
    const labels = [...new Set(ignoreWords.value.split(/\r?\n/)
      .map(line => line.trim().replace(/\s+/g, ' ').toLowerCase()).filter(Boolean))];
    ignoreSave.disabled = true;
    ignoreWords.disabled = true;
    try {
      await chrome.storage.sync.set({ [storageKey]: labels });
      ignoreWords.value = labels.join('\n');
      ignoreStatus.textContent = 'Saved.';
    } catch {
      ignoreStatus.textContent = 'Couldn’t save ignored words.';
    } finally {
      ignoreWords.disabled = ignoreSave.disabled = false;
    }
  });
});

// ---- Clear Data: delete the saved profile URLs of every case except the one open in the current tab ----
const clearButton = document.getElementById('clear-data');
const clearStatus = document.getElementById('clear-data-status');
let openCase = null;
let clearTargets = [];
let clearArmed = 0;

async function prepareClear() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const url = tab?.url ? new URL(tab.url) : null;
    if (url?.origin === 'https://next.socialmediareportbuilder.com') openCase = /^\/webform\/([^/]+)(?:\/|$)/.exec(url.pathname)?.[1] ?? null;
  } catch { /* no readable tab: nothing is kept */ }
  try {
    const all = await chrome.storage.local.get(null);
    clearTargets = Object.keys(all).filter(key => /^(?:case|privacy):/.test(key) && key.slice(key.indexOf(':') + 1) !== openCase);
  } catch {
    clearStatus.textContent = 'Couldn’t read the saved data.';
    return;
  }
  const n = new Set(clearTargets.map(key => key.slice(key.indexOf(':') + 1))).size;
  clearButton.disabled = !n;
  clearStatus.textContent = (n ? `${n} other case${n === 1 ? '' : 's'} saved` : 'No other cases saved')
    + (openCase ? ` · case ${openCase} is kept` : '');
}

clearButton.addEventListener('click', async () => {
  const n = new Set(clearTargets.map(key => key.slice(key.indexOf(':') + 1))).size;
  if (!n) return;
  if (!clearArmed) {
    clearButton.textContent = `Click again to clear ${n} case${n === 1 ? '' : 's'}`;
    clearButton.classList.add('armed');
    clearArmed = setTimeout(() => {
      clearArmed = 0;
      clearButton.textContent = 'Clear Data';
      clearButton.classList.remove('armed');
    }, 4000);
    return;
  }
  clearTimeout(clearArmed);
  clearArmed = 0;
  clearButton.disabled = true;
  clearButton.classList.remove('armed');
  clearButton.textContent = 'Clear Data';
  try {
    await chrome.storage.local.remove(clearTargets);
  } catch {
    clearStatus.textContent = 'Couldn’t clear the data.';
    clearButton.disabled = false;
    return;
  }
  await prepareClear();
  clearStatus.textContent = `Cleared ${n} case${n === 1 ? '' : 's'}` + (openCase ? ` · case ${openCase} kept` : '') + '.';
});
prepareClear();

// ---- Client: Standard or one of clients/*.js (each registers itself in RTS_CLIENTS) ----
const clientBox = document.getElementById('client');
chrome.storage.sync.get({ client: 'standard' }, ({ client }) => {
  const clients = Object.entries(globalThis.RTS_CLIENTS || {})
    .sort((a, b) => a[1].names[0].localeCompare(b[1].names[0]));
  const options = [['standard', 'Standard'], ...clients.map(([key, c]) => [key, c.names[0]])];
  for (const [value, label] of options) clientBox.add(new Option(label, value));
  let saved = options.some(([value]) => value === client) ? client : 'standard';
  clientBox.value = saved;
  clientBox.disabled = false;
  clientBox.addEventListener('change', async () => {
    const next = clientBox.value;
    clientBox.disabled = true;
    try {
      await chrome.storage.sync.set({ client: next });
      saved = next;
      status.textContent = '';
    } catch {
      clientBox.value = saved;
      status.textContent = 'Couldn’t save the client.';
    } finally {
      clientBox.disabled = false;
    }
  });
});
