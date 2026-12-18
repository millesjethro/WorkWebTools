(() => {
  "use strict";

  let msgId = Math.floor(Math.random() * 10000);

  function callBackground(type, data) {
    const message = { id: msgId++, type, data, timestamp: Date.now() };
    return chrome.runtime.sendMessage(message).then((resp) => {
      if (!resp) throw new Error("No response from background script");
      if (resp.err) throw new Error(resp.err.message || String(resp.err));
      return resp.res;
    });
  }

  function escapeAttr(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }
  const escapeHtml = escapeAttr;

  function anchorTabId() {
    const params = new URLSearchParams(location.search);
    const raw = params.get("anchorTabId");
    return raw !== null ? Number(raw) : undefined;
  }

  // ---------- Draft persistence (so navigating to Instructions and back doesn't lose your rows) ----------
  const DRAFT_KEY = "sdcBulkModeDraft";
  function saveDraft() {
    try {
      const rows = Array.from(document.querySelectorAll("#rows .row")).map((row) => ({
        tabId: row.dataset.tabId ? Number(row.dataset.tabId) : null,
        key: row.dataset.key,
        url: row.querySelector(".url-input").value,
        actionType: row.querySelector(".row-mode").value,
        maxShots: row.querySelector(".row-shots").value,
        fileName: row.dataset.autoDate ? "" : row.querySelector(".name-input").value,
      }));
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({
        rows,
        source: captureSource.value,
        pastedUrls: pastedUrls.value,
        actionType: document.getElementById("actionType").value,
        maxShots: sharedMaxShots.value,
        saveMetadata: document.getElementById("saveMetadataChk").checked,
        shortPlatformPrefixes: document.getElementById("shortPlatformPrefixesChk").checked,
        allSame: document.getElementById("allSameChk").checked,
      }));
    } catch (e) {}
  }
  function loadDraft() {
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }
  const draft = loadDraft();

  // ---------- Toast notifications ----------
  const toastEl = document.getElementById("toast");
  let toastTimer = null;
  function showToast(message, kind = "default") {
    clearTimeout(toastTimer);
    toastEl.textContent = message;
    toastEl.className = "toast toast--show" + (kind !== "default" ? ` toast--${kind}` : "");
    toastEl.hidden = false;
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("toast--show");
      setTimeout(() => {
        toastEl.hidden = true;
      }, 220);
    }, 2600);
  }

  // ---------- Instructions (separate page) ----------
  document.getElementById("instructionBtn").addEventListener("click", () => {
    saveDraft();
    window.location.href = "instructions.html" + window.location.search;
  });

  // ---------- Exit ----------
  document.getElementById("exitBtn").addEventListener("click", () => {
    chrome.tabs.getCurrent((tab) => {
      if (tab && tab.id != null) chrome.tabs.remove(tab.id);
      else window.close();
    });
  });

  // ---------- URL list rows ----------
  const rowsEl = document.getElementById("rows");
  const captureSource = document.getElementById("captureSource");
  const pastedUrls = document.getElementById("pastedUrls");
  const pastedUrlsField = document.getElementById("pastedUrlsField");
  const actionTypeEl = document.getElementById("actionType");
  const saveMetadataChk = document.getElementById("saveMetadataChk");
  const shortPlatformPrefixesChk = document.getElementById("shortPlatformPrefixesChk");
  const allSameChk = document.getElementById("allSameChk");
  const rowModeLabel = document.getElementById("rowModeLabel");
  const startBtn = document.getElementById("startBtn");
  const cancelBtn = document.getElementById("cancelBtn");
  const progressLine = document.getElementById("progressLine");
  const detailsToggle = document.getElementById("detailsToggle");
  const logWrap = document.getElementById("logWrap");
  const logList = document.getElementById("logList");
  const sharedShotsLabel = document.getElementById("sharedShotsLabel");
  const sharedMaxShots = document.getElementById("sharedMaxShots");
  const rowShotsLabel = document.getElementById("rowShotsLabel");

  function createCaptureRow(entry, saved) {
    const row = document.createElement("div");
    row.className = "row";
    row.dataset.key = entry.key;
    if (entry.tabId != null) row.dataset.tabId = entry.tabId;
    row.innerHTML = `
      <input type="url" class="url-input" aria-label="URL" readonly />
      <span class="filename-check" role="status"></span>
      <input type="text" class="name-input" aria-label="File name" placeholder="(optional)" />
      <input type="number" class="max-shots row-shots" aria-label="Max Shots for this row" min="1" step="1" hidden />
    `;
    const name = row.querySelector(".name-input");
    name.value = saved?.fileName || "";
    name.addEventListener("input", () => {
      delete row.dataset.autoDate;
      delete row.dataset.dateLookup;
      setFilenameCheck(row, "", "");
      if (!name.value.trim()) refreshFilenamePreviews();
    });
    const mode = document.createElement("select");
    mode.className = "mode-select row-mode";
    mode.setAttribute("aria-label", "Capture mode for this row");
    mode.append(...Array.from(actionTypeEl.options, option => option.cloneNode(true)));
    mode.value = saved?.actionType || actionTypeEl.value;
    const shots = row.querySelector(".row-shots");
    shots.value = saved?.maxShots || sharedMaxShots.value;
    row.insertBefore(mode, shots);
    mode.addEventListener("change", updateCaptureModes);
    return row;
  }

  function rowCaptureMode(row) {
    return allSameChk.checked ? actionTypeEl.value : row.querySelector(".row-mode").value;
  }

  function setFilenameCheck(row, state, label) {
    const status = row.querySelector(".filename-check");
    status.dataset.state = state;
    status.textContent = state === "ready" ? "✓" : state === "unavailable" ? "–" : "";
    status.title = label;
    status.setAttribute("aria-label", label);
  }

  const dateLookups = new Map();
  const dateQueue = [];
  let activeDateLookups = 0;
  let starting = false;

  function drainDateQueue() {
    if (starting || batchWasRunning) return;
    while (activeDateLookups < 3 && dateQueue.length) {
      const {url, postUrl, tiktokId, tabId, resolve} = dateQueue.shift();
      activeDateLookups++;
      const tabDate = tabId == null ? Promise.resolve(null)
        : callBackground("getBulkPostDate", {url, tabId}).catch(() => null);
      tabDate.then(date => {
        const knownDate = bulkPostDateOnly(date);
        if (knownDate) return knownDate;
        if (tiktokId) return tiktokPostDateFromId(tiktokId);
        return starting || batchWasRunning ? null : fetchBulkInstagramDate(postUrl);
      })
        .then(resolve, () => resolve(null)).finally(() => {
          activeDateLookups--;
          drainDateQueue();
        });
    }
  }

  function rowDateRequest(row) {
    if (!["post", "postComments"].includes(rowCaptureMode(row))) return null;
    const url = row.querySelector(".url-input").value;
    const postUrl = bulkInstagramPostUrl(url);
    const tiktokId = bulkTikTokPostId(url);
    if (!postUrl && !tiktokId) return null;
    const tabId = row.dataset.tabId ? Number(row.dataset.tabId) : null;
    return {url, postUrl, tiktokId, tabId, key: tabId == null ? postUrl || `tiktok:${tiktokId}` : `${tabId}:${url}`};
  }

  function refreshFilenamePreviews() {
    if (starting || batchWasRunning) return;
    for (const row of rowsEl.children) {
      const name = row.querySelector(".name-input");
      const request = rowDateRequest(row);
      if (row.dataset.dateLookup && row.dataset.dateLookup !== request?.key) {
        if (row.dataset.autoDate) name.value = "";
        delete row.dataset.autoDate;
        delete row.dataset.dateLookup;
        setFilenameCheck(row, "", "");
      }
      if (!request || name.value.trim() || row.dataset.dateLookup === request.key) continue;
      row.dataset.dateLookup = request.key;
      setFilenameCheck(row, "loading", "Checking post date");
      if (!dateLookups.has(request.key)) {
        dateLookups.set(request.key, new Promise(resolve => dateQueue.push({...request, resolve})));
      }
      dateLookups.get(request.key).then(date => {
        if (row.dataset.dateLookup !== request.key || name.value.trim()) return;
        if (starting || batchWasRunning) {
          delete row.dataset.dateLookup;
          setFilenameCheck(row, "", "");
          return;
        }
        if (date) {
          name.value = date;
          row.dataset.autoDate = date;
          setFilenameCheck(row, "ready", `Post date found: ${date}`);
        } else {
          setFilenameCheck(row, "unavailable", "Post date will be checked during capture");
        }
      });
    }
    drainDateQueue();
  }

  function syncModeControls(locked) {
    allSameChk.disabled = locked;
    actionTypeEl.disabled = locked || !allSameChk.checked;
    rowModeLabel.hidden = allSameChk.checked;
    sharedShotsLabel.hidden = !allSameChk.checked || actionTypeEl.value !== "timeline";
    sharedMaxShots.disabled = locked;
    const showRowShots = !allSameChk.checked &&
      Array.from(rowsEl.querySelectorAll(".row-mode")).some(mode => mode.value === "timeline");
    rowShotsLabel.hidden = !showRowShots;
    rowsEl.classList.toggle("has-row-shots", showRowShots);
    rowsEl.querySelectorAll(".row-mode").forEach((mode) => {
      mode.hidden = allSameChk.checked;
      mode.disabled = locked;
      const shots = mode.nextElementSibling;
      shots.hidden = allSameChk.checked || mode.value !== "timeline";
      shots.disabled = locked;
    });
  }

  function updateCaptureModes() {
    syncModeControls(false);
    refreshFilenamePreviews();
  }
  actionTypeEl.addEventListener("change", updateCaptureModes);
  allSameChk.addEventListener("change", updateCaptureModes);

  function badgeFor(status) {
    if (status === "done") return '<span class="badge done">done</span>';
    if (status === "error") return '<span class="badge error">error</span>';
    if (status === "cancelled") return '<span class="badge cancelled">cancelled</span>';
    return '<span class="badge current">running</span>';
  }

  function renderLog(log, current) {
    const rows = (log || [])
      .map((item, idx) => ({ item, idx }))
      .reverse()
      .map(({ item, idx }) => {
        const names = item.fileName ? item.fileName.split(", ").filter(Boolean) : [];
        const nameBit = names.length
          ? `<span class="log-name">${names.map((n) => escapeHtml(n) + ".jpg").join(", ")}</span>`
          : item.status === "error" && item.message
            ? `<span class="log-name" style="white-space:normal;color:var(--danger)">${escapeHtml(item.message)}</span>`
            : "";
        return `<li><span class="log-url">${escapeHtml(item.url)}</span>${nameBit}${badgeFor(item.status)}</li>`;
      });
    if (current) rows.unshift(`<li><span class="log-url">${escapeHtml(current)}</span>${badgeFor("running")}</li>`);
    logList.innerHTML = rows.join("");
  }

  let activeRows = [];

  function setRowsLocked(locked) {
    syncModeControls(locked);
    captureSource.disabled = locked;
    pastedUrls.disabled = locked;
    saveMetadataChk.disabled = locked;
    shortPlatformPrefixesChk.disabled = locked;
    rowsEl.querySelectorAll(".name-input").forEach((input) => {
      input.disabled = locked;
    });
  }

  function syncRowsWithLog(log) {
    const byTab = new Map((log || []).map(entry => [entry.tabId, entry]));
    activeRows.forEach((row, index) => {
      const entry = row.dataset.tabId ? byTab.get(Number(row.dataset.tabId)) : log?.[index];
      row.classList.toggle("row--done", entry?.status === "done");
      row.classList.toggle("row--error", entry?.status === "error");
    });
  }

  let batchWasRunning = false;
  function render(status) {
    if (!status) {
      syncRowsWithLog([]);
      progressLine.hidden = true;
      detailsToggle.hidden = true;
      logWrap.hidden = true;
      startBtn.hidden = false;
      startBtn.disabled = false;
      cancelBtn.hidden = true;
      setRowsLocked(false);
      batchWasRunning = false;
      refreshFilenamePreviews();
      return;
    }
    const { total, completed, log, running, current } = status;
    progressLine.hidden = false;
    progressLine.textContent = running
      ? `PROGRESS ${completed + 1}/${total} : ${current || ""}`
      : `Finished: ${(log || []).filter(item => item.status === "done").length} of ${total} captured`;

    startBtn.hidden = !!running;
    startBtn.disabled = !!running;
    cancelBtn.hidden = !running;
    cancelBtn.disabled = false;
    setRowsLocked(!!running);

    detailsToggle.hidden = !(log && log.length);
    renderLog(log, running ? current : null);
    syncRowsWithLog(log);

    if (batchWasRunning && !running) {
      const errors = (log || []).filter((i) => i.status === "error").length;
      const cancelled = (log || []).some((i) => i.status === "cancelled");
      if (cancelled) showToast(`Bulk capture cancelled (${completed} of ${total} done)`);
      else if (errors) showToast(`Bulk capture finished with ${errors} error${errors > 1 ? "s" : ""} (${completed}/${total})`, "error");
      else showToast(`Bulk capture finished — ${completed}/${total} done`, "success");
    }
    batchWasRunning = !!running;
    if (!running) refreshFilenamePreviews();
  }

  // Click a row's link to go to that tab.
  setupRowTabJump({
    rowsEl,
    isRunning: () => starting || batchWasRunning,
    notify: (message) => showToast(message),
    anchorTabId: Number.isInteger(anchorTabId()) ? anchorTabId() : null
  });

  detailsToggle.addEventListener("click", () => {
    logWrap.hidden = !logWrap.hidden;
    detailsToggle.textContent = logWrap.hidden ? "Show details ▾" : "Hide details ▴";
  });

  function pastedEntries(validate) {
    const counts = new Map();
    return pastedUrls.value.split(/\r?\n/).flatMap((line, index) => {
      if (!line.trim()) return [];
      const url = URL.parse(line.trim());
      if (!url || !["http:", "https:"].includes(url.protocol) || url.username || url.password) {
        if (validate) throw new Error(`Enter a valid web URL on line ${index + 1}.`);
        return [];
      }
      const count = (counts.get(url.href) || 0) + 1;
      counts.set(url.href, count);
      return [{url: url.href, key: `url:${count}:${url.href}`}];
    });
  }

  let rowsRequest = 0;
  const rowsBySource = {tabs: new Map(), urls: new Map()};
  async function refreshCaptureRows(validateUrls = false) {
    const request = ++rowsRequest;
    const source = captureSource.value;
    const useTabs = source === "tabs";
    pastedUrlsField.hidden = useTabs;
    let entries;
    if (useTabs) {
      const {tabs} = await callBackground("getOpenTabs", {anchorTabId: anchorTabId()});
      entries = tabs.map(tab => ({tabId: tab.id, url: tab.url, key: `tab:${tab.id}`}));
    } else {
      entries = pastedEntries(validateUrls);
    }
    if (request !== rowsRequest) return [];

    const existing = rowsBySource[source];
    const rows = entries.map(entry => {
      const saved = draft?.rows?.find(item => item.url === entry.url && (
        item.key === entry.key || (entry.tabId != null && item.tabId === entry.tabId)
      ));
      const row = existing.get(entry.key) || createCaptureRow(entry, saved);
      row.querySelector(".url-input").value = entry.url;
      return row;
    });
    rowsBySource[source] = new Map(rows.map(row => [row.dataset.key, row]));
    rowsEl.replaceChildren(...rows);
    syncModeControls(starting || batchWasRunning);
    return entries;
  }

  async function updateSource() {
    if (starting || batchWasRunning) return;
    try {
      await refreshCaptureRows();
      refreshFilenamePreviews();
    } catch (error) {
      showToast(error.message, "error");
    }
  }
  captureSource.addEventListener("change", updateSource);
  let pastedUrlsTimer;
  pastedUrls.addEventListener("input", () => {
    clearTimeout(pastedUrlsTimer);
    pastedUrlsTimer = setTimeout(updateSource, 250);
  });

  startBtn.addEventListener("click", async () => {
    starting = true;
    startBtn.disabled = true;
    setRowsLocked(true);
    try {
      const useTabs = captureSource.value === "tabs";
      const entries = await refreshCaptureRows(true);
      if (!entries.length) throw new Error(useTabs ? "No web tabs to capture in this window." : "Paste at least one URL to capture.");
      setRowsLocked(true);
      activeRows = Array.from(rowsEl.children);
      const items = entries.map((entry, index) => {
        const row = activeRows[index];
        const actionType = rowCaptureMode(row);
        const shotsInput = allSameChk.checked ? sharedMaxShots : row.querySelector(".row-shots");
        const maxShots = actionType === "timeline" ? shotsInput.valueAsNumber : undefined;
        if (actionType === "timeline" && (!Number.isSafeInteger(maxShots) || maxShots < 1)) {
          shotsInput.focus();
          throw new Error("Enter a whole number of at least 1 for Max Shots.");
        }
        const autoDate = row.dataset.dateLookup === rowDateRequest(row)?.key ? row.dataset.autoDate : undefined;
        const fileName = row.querySelector(".name-input").value.trim();
        return {
          tabId: entry.tabId, url: entry.url, fileName: row.dataset.autoDate ? "" : fileName,
          previewDate: autoDate, actionType, maxShots
        };
      });
      saveDraft();
      const result = await callBackground("startBatchCapture", {
        items,
        actionType: actionTypeEl.value,
        anchorTabId: anchorTabId(),
        saveMetadata: saveMetadataChk.checked,
        shortPlatformPrefixes: shortPlatformPrefixesChk.checked,
        useTabs,
      });
      if (!result?.started) throw new Error(result?.error || "No tabs to capture");
    } catch (err) {
      progressLine.hidden = false;
      progressLine.textContent = "Failed to start: " + err.message;
      startBtn.disabled = false;
      setRowsLocked(false);
      starting = false;
      refreshFilenamePreviews();
    } finally {
      starting = false;
    }
  });

  cancelBtn.addEventListener("click", async () => {
    cancelBtn.disabled = true;
    try {
      await callBackground("cancelBatchCapture", {});
    } catch (err) {
      console.error(err);
    }
  });

  if (draft) {
    if (draft.actionType) actionTypeEl.value = draft.actionType;
    allSameChk.checked = draft.allSame !== false;
    sharedMaxShots.value = draft.maxShots || "10";
    saveMetadataChk.checked = !!draft.saveMetadata;
    shortPlatformPrefixesChk.checked = !!draft.shortPlatformPrefixes;
    if (draft.source === "urls") captureSource.value = "urls";
    pastedUrls.value = draft.pastedUrls || "";
  }
  syncModeControls(false);

  // ---------- Shared message listener ----------
  let receivedProgress = false;
  chrome.runtime.onMessage.addListener((message) => {
    if (!message) return;
    if (message.type === "batchProgress") {
      receivedProgress = true;
      render(message.data);
    }
  });

  startBtn.disabled = true;
  refreshCaptureRows().then(() => {
    activeRows = Array.from(rowsEl.children);
    return callBackground("getBatchStatus", {});
  }).then((status) => {
    if (receivedProgress) return;
    const activeStatus = status?.running ? status : null;
    render(activeStatus);
    if (!activeStatus && !activeRows.length && captureSource.value === "tabs") {
      progressLine.hidden = false;
      progressLine.textContent = "No web tabs to capture in this window.";
    }
  }).catch((err) => {
    render(null);
    progressLine.hidden = false;
    progressLine.textContent = "Couldn't load the capture rows: " + err.message;
  });
})();
