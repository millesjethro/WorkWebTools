// highlights-bulk.js
// Bulk Mode for the Related Highlights captures that run on the section
// capture engine: YouTube (videos and Shorts), LinkedIn (posts) and Google
// (single reviews). Each platform gets its own page and labels:
// highlights-bulk.html?platform=youtube|linkedin|google[&anchorTabId=N]
//
// The captures run here, in this window, with the same engine and selectors
// as the popup (section-capture/), one row after another.

(() => {
  "use strict";

  // ---------- The three bulk modes ----------

  function parseUrl(value) {
    try { return new URL(value); } catch { return null; }
  }

  function youTubeVideo(url) {
    const u = parseUrl(url);
    if (!u || !/(^|\.)youtube\.com$/.test(u.hostname) || u.hostname === "music.youtube.com") return null;
    const shorts = /^\/shorts\/([\w-]{6,})/.exec(u.pathname);
    if (shorts) return { id: shorts[1], shorts: true };
    if (u.pathname === "/watch" && u.searchParams.get("v")) return { id: u.searchParams.get("v"), shorts: false };
    return null;
  }

  function linkedInPost(url) {
    const u = parseUrl(url);
    if (!u || !/(^|\.)linkedin\.[a-z.]+$/.test(u.hostname)) return null;
    try { return linkedInPostId(u.href) || null; } catch { return null; } // from linkedin-capture.js
  }

  function isGoogle(url) {
    const u = parseUrl(url);
    return !!u && /(^|\.)google\.[a-z.]+$/.test(u.hostname);
  }

  const BULK_MODES = {
    youtube: {
      title: "YouTube Bulk Mode",
      sub: "Related Highlights · videos and Shorts",
      urlsLabel: "Video and Shorts URLs",
      modes: [
        { id: "no_comments", label: "Videos/Shorts: w/out Comments" },
        { id: "with_comments_15k", label: "Videos/Shorts: with Comments" }
      ],
      accepts: (url) => !!youTubeVideo(url),
      rejectReason: "Not a YouTube video or Shorts link (youtube.com/watch?v=… or /shorts/…)",
      targetFor: (url) => (youTubeVideo(url)?.shorts ? "shorts_watch" : "related_highlights_default"),
      defaultName: (url) => {
        const v = youTubeVideo(url);
        return v ? `YouTube-${v.shorts ? "Shorts-" : ""}${v.id}` : "YouTube";
      },
      help: [
        "Paste youtube.com/watch?v=… and /shorts/… links, or use the open YouTube tabs in your window.",
        "Each link is captured as a video or a Short automatically, from its address.",
        "w/out Comments captures the player and description. with Comments also captures the comments, up to the first 15,000px."
      ]
    },
    linkedin: {
      title: "LinkedIn Bulk Mode",
      sub: "Related Highlights · posts",
      urlsLabel: "Post URLs",
      modes: [{ id: "no_comments", label: "Post" }],
      accepts: (url) => !!linkedInPost(url),
      rejectReason: "Not a LinkedIn post link (linkedin.com/posts/… or /feed/update/urn:li:…)",
      targetFor: () => "related_highlights_rh",
      defaultName: (url) => `LinkedIn-${linkedInPost(url) || "Post"}`,
      help: [
        "Paste linkedin.com/posts/… or linkedin.com/feed/update/urn:li:… links, or use the open LinkedIn post tabs.",
        "Each post is captured with its text expanded and its comments left out, the same as the popup's Post option.",
        "Stay signed in to LinkedIn in the capture window."
      ]
    },
    google: {
      title: "Google Review Bulk Mode",
      sub: "Single reviews",
      urlsLabel: "Review URLs",
      modes: [{ id: "default", label: "Single Review" }],
      accepts: (url) => isGoogle(url),
      rejectReason: "Not a Google link",
      targetFor: () => "single_review_default",
      defaultName: (url, index) => `Google-Review-${index + 1}`,
      help: [
        "Paste the links of single Google reviews, or use the open Google review tabs.",
        "Each review is captured the same way as the popup's Single Review option."
      ]
    }
  };

  const params = new URLSearchParams(location.search);
  const platformId = params.get("platform");
  const bulk = BULK_MODES[platformId];
  const platform = PLATFORMS.find((p) => p.id === platformId);
  const capture = CAPTURES[platformId];
  const anchorTabId = params.has("anchorTabId") ? Number(params.get("anchorTabId")) : null;

  // ---------- Page elements ----------
  const $ = (id) => document.getElementById(id);
  const rowsEl = $("rows");
  const captureSource = $("captureSource");
  const pastedUrls = $("pastedUrls");
  const pastedUrlsField = $("pastedUrlsField");
  const actionTypeEl = $("actionType");
  const allSameChk = $("allSameChk");
  const rowModeLabel = $("rowModeLabel");
  const saveMetadataChk = $("saveMetadataChk");
  const startBtn = $("startBtn");
  const cancelBtn = $("cancelBtn");
  const progressLine = $("progressLine");
  const detailsToggle = $("detailsToggle");
  const logWrap = $("logWrap");
  const logList = $("logList");
  const toastEl = $("toast");

  if (!bulk || !platform || !capture) {
    $("bulkTitle").textContent = "Bulk Mode unavailable";
    progressLine.hidden = false;
    progressLine.textContent = "Open Bulk Mode from the SOCIAL CAPTURE popup on YouTube, LinkedIn or Google.";
    startBtn.disabled = true;
    return;
  }

  document.title = `SOCIAL CAPTURE — ${bulk.title}`;
  $("bulkTitle").textContent = bulk.title;
  $("bulkSub").textContent = `SOCIAL CAPTURE · ${bulk.sub} · captures run in row order`;
  $("pastedUrlsLabel").textContent = bulk.urlsLabel;
  for (const mode of bulk.modes) actionTypeEl.add(new Option(mode.label, mode.id));
  const singleMode = bulk.modes.length === 1;
  $("allSameToggle").hidden = singleMode;
  for (const line of [
    ...bulk.help,
    "File name is optional. Blank names are made from the link. Duplicate names are saved as \"name (1)\", \"name (2)\" and so on.",
    "Turn on Metadata to save the link, capture mode and time in a .txt file named after the screenshot.",
    "Open tabs captures the matching tabs of your window in order. Paste URLs opens a separate capture window and reuses one tab.",
    "Click a row's link to go to that exact tab (with Paste URLs, a tab that already has that link open). Turned off while a capture is running.",
    "Cancel stops the run as soon as it can. Closing this window also stops it."
  ]) {
    const li = document.createElement("li");
    li.textContent = line;
    $("helpList").appendChild(li);
  }

  // ---------- Helpers ----------

  let toastTimer = null;
  function showToast(message, kind = "default") {
    clearTimeout(toastTimer);
    toastEl.textContent = message;
    toastEl.className = "toast toast--show" + (kind !== "default" ? ` toast--${kind}` : "");
    toastEl.hidden = false;
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("toast--show");
      setTimeout(() => { toastEl.hidden = true; }, 220);
    }, 2600);
  }

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function sanitizeFileName(name) {
    return name.trim().replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-").replace(/^\.+/, "").slice(0, 150);
  }

  // ---------- Draft (kept while this window is open) ----------
  const DRAFT_KEY = `socialCaptureHighlightsBulk:${platformId}`;
  function saveDraft() {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({
        source: captureSource.value,
        pastedUrls: pastedUrls.value,
        actionType: actionTypeEl.value,
        allSame: allSameChk.checked,
        saveMetadata: saveMetadataChk.checked,
        rows: Array.from(rowsEl.children).map((row) => ({
          key: row.dataset.key,
          fileName: row.querySelector(".name-input").value,
          mode: row.querySelector(".row-mode").value
        }))
      }));
    } catch {}
  }
  let draft = null;
  try { draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "null"); } catch {}

  // ---------- Rows ----------

  const rowCache = { tabs: new Map(), urls: new Map() };

  function createRow(entry, index) {
    const row = document.createElement("div");
    row.className = "row";
    row.dataset.key = entry.key;
    if (entry.tabId != null) row.dataset.tabId = String(entry.tabId);

    const url = document.createElement("input");
    url.type = "url";
    url.className = "url-input";
    url.readOnly = true;
    url.setAttribute("aria-label", "URL");

    const name = document.createElement("input");
    name.type = "text";
    name.className = "name-input";
    name.setAttribute("aria-label", "File name");
    name.addEventListener("input", saveDraft);

    const mode = document.createElement("select");
    mode.className = "mode-select row-mode";
    mode.setAttribute("aria-label", "Capture mode for this row");
    for (const m of bulk.modes) mode.add(new Option(m.label, m.id));
    mode.addEventListener("change", saveDraft);

    const saved = draft?.rows?.find((r) => r.key === entry.key);
    if (saved) {
      name.value = saved.fileName || "";
      if (bulk.modes.some((m) => m.id === saved.mode)) mode.value = saved.mode;
    } else {
      mode.value = actionTypeEl.value;
    }

    const note = document.createElement("span");
    note.className = "row-note";

    row.append(url, name, mode, note);
    return row;
  }

  function updateRow(row, entry, index) {
    row.querySelector(".url-input").value = entry.url;
    row.querySelector(".name-input").placeholder = bulk.defaultName(entry.url, index);
    const ok = bulk.accepts(entry.url);
    row.classList.toggle("row--skip", !ok);
    const note = row.querySelector(".row-note");
    note.textContent = ok ? "" : "skipped";
    note.title = ok ? "" : bulk.rejectReason;
  }

  async function sourceWindowId() {
    if (anchorTabId != null) {
      const tab = await chrome.tabs.get(anchorTabId).catch(() => null);
      if (tab) return tab.windowId;
    }
    const windows = await chrome.windows.getAll({ windowTypes: ["normal"] });
    return (windows.find((w) => w.focused) || windows[0])?.id ?? null;
  }

  async function tabEntries() {
    const windowId = await sourceWindowId();
    if (windowId == null) return [];
    const tabs = await chrome.tabs.query({ windowId });
    return tabs
      .filter((tab) => tab.url && bulk.accepts(tab.url))
      .sort((a, b) => a.index - b.index)
      .map((tab) => ({ tabId: tab.id, url: tab.url, key: `tab:${tab.id}` }));
  }

  function pastedEntries() {
    const counts = new Map();
    return pastedUrls.value.split(/\r?\n/).flatMap((line) => {
      const text = line.trim();
      if (!text) return [];
      const u = parseUrl(text);
      const url = u && ["http:", "https:"].includes(u.protocol) ? u.href : text;
      const count = (counts.get(url) || 0) + 1;
      counts.set(url, count);
      return [{ url, key: `url:${count}:${url}` }];
    });
  }

  let rowsRequest = 0;
  async function refreshRows() {
    const request = ++rowsRequest;
    const source = captureSource.value;
    pastedUrlsField.hidden = source === "tabs";
    const entries = source === "tabs" ? await tabEntries() : pastedEntries();
    if (request !== rowsRequest) return null;
    const cache = rowCache[source];
    const rows = entries.map((entry, index) => {
      const row = cache.get(entry.key) || createRow(entry, index);
      updateRow(row, entry, index);
      return row;
    });
    rowCache[source] = new Map(rows.map((row) => [row.dataset.key, row]));
    rowsEl.replaceChildren(...rows);
    syncModeControls(running);
    if (!running) {
      progressLine.hidden = rows.length > 0;
      progressLine.textContent = source === "tabs"
        ? `No ${bulk.title.replace(" Bulk Mode", "")} tabs to capture in this window.`
        : "";
    }
    return entries;
  }

  function syncModeControls(locked) {
    const perRow = !singleMode && !allSameChk.checked;
    actionTypeEl.disabled = locked || perRow;
    actionTypeEl.hidden = singleMode;
    allSameChk.disabled = locked;
    rowModeLabel.hidden = !perRow;
    captureSource.disabled = locked;
    pastedUrls.disabled = locked;
    saveMetadataChk.disabled = locked;
    rowsEl.querySelectorAll(".row").forEach((row) => {
      const mode = row.querySelector(".row-mode");
      mode.hidden = !perRow;
      mode.disabled = locked;
      row.querySelector(".name-input").disabled = locked;
    });
  }

  // ---------- Log ----------

  function badge(status) {
    const span = document.createElement("span");
    span.className = `badge ${status === "running" ? "current" : status}`;
    span.textContent = status;
    return span;
  }

  function renderLog(log, current) {
    const items = [];
    if (current) {
      const li = document.createElement("li");
      const url = document.createElement("span");
      url.className = "log-url";
      url.textContent = current;
      li.append(url, badge("running"));
      items.push(li);
    }
    for (const entry of [...log].reverse()) {
      const li = document.createElement("li");
      const url = document.createElement("span");
      url.className = "log-url";
      url.textContent = entry.url;
      li.appendChild(url);
      if (entry.fileName || entry.message) {
        const name = document.createElement("span");
        name.className = entry.status === "error" ? "log-name log-name--error" : "log-name";
        name.textContent = entry.status === "error" ? entry.message : entry.fileName;
        li.appendChild(name);
      }
      li.appendChild(badge(entry.status));
      items.push(li);
    }
    logList.replaceChildren(...items);
    detailsToggle.hidden = items.length === 0;
  }

  detailsToggle.addEventListener("click", () => {
    logWrap.hidden = !logWrap.hidden;
    detailsToggle.textContent = logWrap.hidden ? "Show details ▾" : "Hide details ▴";
  });

  // ---------- Capturing one row ----------

  async function waitForTabComplete(tabId, timeoutMs = 30000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      checkCancel();
      const tab = await chrome.tabs.get(tabId).catch(() => null);
      if (!tab) throw new Error("The capture tab was closed.");
      if (tab.status === "complete") return tab;
      await wait(400);
    }
    throw new Error("The page took too long to load.");
  }

  function asList(value) {
    return (Array.isArray(value) ? value : [value]).filter((s) => typeof s === "string" && s);
  }

  // Waits until the part of the page this capture starts and ends at exists.
  async function waitForSection(tabId, target, timeoutMs = 20000) {
    const start = asList(target.startSelector);
    const end = asList(target.endSelector);
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      checkCancel();
      const [result] = await chrome.scripting.executeScript({
        target: { tabId },
        func: (startList, endList) => {
          const found = (list) => list.some((sel) => {
            try { return !!document.querySelector(sel); } catch { return false; }
          });
          return found(startList) && found(endList);
        },
        args: [start, end]
      }).catch(() => [null]);
      if (result?.result) return;
      await wait(500);
    }
    throw new Error("The part of the page to capture did not appear. Check that the link opens a single item and that you are signed in.");
  }

  function canvasToBlob(canvas) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The screenshot could not be encoded. Try a shorter section."))),
        "image/jpeg", 0.92);
    });
  }

  async function download(blob, filename) {
    const url = URL.createObjectURL(blob);
    try {
      return await chrome.downloads.download({ url, filename, conflictAction: "uniquify" });
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
  }

  const usedNames = new Map();
  function uniqueName(base) {
    const count = usedNames.get(base) || 0;
    usedNames.set(base, count + 1);
    return count === 0 ? base : `${base} (${count})`;
  }

  async function captureRow(tab, item) {
    const targetId = bulk.targetFor(item.url);
    const rawTarget = platform.targets.find((t) => t.id === targetId);
    if (!rawTarget) throw new Error("This capture is not set up for this platform.");
    const section = item.mode;
    const { mode } = Engine.modeFor(section);
    const resolved = Engine.resolveForSection(rawTarget, section);

    await waitForSection(tab.id, resolved);
    await wait(1200); // let late images and text settle
    checkCancel();
    await Engine.ensureContentScript(tab.id);

    const ctx = {
      tab, target: resolved, captureTarget: resolved, section,
      mode, landingCount: 0, continueFrom: 0, photoIndex: null,
      itemsSelector: resolved.itemsInclude || null,
      landingItems: capture.landingItems || null,
      landingCutAt: capture.landingCutAt || "screen",
      format: "jpeg",
      progressKey: Engine.continueKey(tab.url, platform.id, rawTarget.id),
      setStatus: (msg) => {
        checkCancel();
        progressLine.textContent = `PROGRESS ${item.index + 1}/${item.total} : ${msg}`;
      }
    };

    try {
      const result = await capture.run(ctx);
      if (result.nothingLeft) throw new Error(result.message || "Nothing to capture.");
      const blob = await canvasToBlob(result.canvas);
      const fileName = uniqueName(item.fileName || bulk.defaultName(item.url, item.index));
      await download(blob, `${fileName}.jpg`);
      if (item.saveMetadata) {
        const modeLabel = bulk.modes.find((m) => m.id === section)?.label || section;
        const text = [
          `URL: ${item.url}`,
          `Platform: ${platform.label}`,
          `Capture mode: ${modeLabel}`,
          `Screenshot: ${fileName}.jpg`,
          `Size: ${Math.round(result.widthPx)}x${Math.round(result.heightPx)}px`,
          `Captured: ${new Date().toISOString()}`
        ].join("\n") + "\n";
        await download(new Blob([text], { type: "text/plain" }), `${fileName}.txt`);
      }
      return `${fileName}.jpg`;
    } finally {
      try { await Engine.sendMessageToTab(tab.id, { action: "restoreHiddenElements" }); } catch {}
    }
  }

  // ---------- Running the rows ----------

  let running = false;
  let cancelled = false;
  class Cancelled extends Error {}
  function checkCancel() {
    if (cancelled) throw new Cancelled("Cancelled");
  }

  async function runAll(items, useTabs) {
    const log = [];
    let captureWindowId = null;
    let workingTabId = null;
    try {
      if (!useTabs) {
        const sourceId = await sourceWindowId();
        const source = sourceId != null ? await chrome.windows.get(sourceId).catch(() => null) : null;
        const bounds = source && source.state === "normal"
          ? { left: source.left, top: source.top, width: source.width, height: source.height }
          : { width: 1280, height: 900 };
        const win = await chrome.windows.create({ url: "about:blank", focused: false, type: "normal", ...bounds });
        captureWindowId = win.id;
        workingTabId = win.tabs[0].id;
      }

      for (const item of items) {
        if (cancelled) { log.push({ url: item.url, status: "cancelled" }); break; }
        progressLine.textContent = `PROGRESS ${item.index + 1}/${item.total} : ${item.url}`;
        renderLog(log, item.url);
        try {
          let tab;
          if (useTabs) {
            tab = await chrome.tabs.get(item.tabId).catch(() => null);
            if (!tab) throw new Error("Tab was closed.");
            if (tab.url !== item.url) throw new Error("The tab moved to another page.");
            await chrome.tabs.update(tab.id, { active: true });
          } else {
            if (!await chrome.tabs.get(workingTabId).catch(() => null)) throw new Error("The capture window was closed.");
            await chrome.tabs.update(workingTabId, { url: item.url, active: true });
            await wait(500);
          }
          tab = await waitForTabComplete(useTabs ? item.tabId : workingTabId);
          if (!bulk.accepts(tab.url)) throw new Error(`The link opened a different page (${tab.url}).`);
          const fileName = await captureRow(tab, item);
          log.push({ url: item.url, status: "done", fileName });
          rowsEl.children[item.rowIndex]?.classList.add("row--done");
        } catch (error) {
          if (error instanceof Cancelled) { log.push({ url: item.url, status: "cancelled" }); break; }
          log.push({ url: item.url, status: "error", message: error.message || String(error) });
          rowsEl.children[item.rowIndex]?.classList.add("row--error");
        }
        renderLog(log, null);
        await wait(useTabs ? 600 : 1500);
      }
    } finally {
      if (captureWindowId != null) await chrome.windows.remove(captureWindowId).catch(() => {});
    }
    return log;
  }

  startBtn.addEventListener("click", async () => {
    if (running) return;
    let entries;
    try {
      entries = await refreshRows();
    } catch (error) {
      showToast(error.message, "error");
      return;
    }
    if (!entries) return;
    const useTabs = captureSource.value === "tabs";
    const rows = Array.from(rowsEl.children);
    const items = [];
    entries.forEach((entry, rowIndex) => {
      if (!bulk.accepts(entry.url)) return;
      const row = rows[rowIndex];
      items.push({
        url: entry.url,
        tabId: entry.tabId,
        rowIndex,
        fileName: sanitizeFileName(row.querySelector(".name-input").value),
        mode: singleMode || allSameChk.checked ? actionTypeEl.value : row.querySelector(".row-mode").value,
        saveMetadata: saveMetadataChk.checked
      });
    });
    if (!items.length) {
      progressLine.hidden = false;
      progressLine.textContent = entries.length
        ? `None of these links can be captured here. ${bulk.rejectReason}.`
        : useTabs ? "No matching tabs to capture in this window." : "Paste at least one URL to capture.";
      return;
    }
    items.forEach((item, index) => { item.index = index; item.total = items.length; });
    const skipped = entries.length - items.length;

    saveDraft();
    running = true;
    cancelled = false;
    usedNames.clear();
    rows.forEach((row) => row.classList.remove("row--done", "row--error"));
    syncModeControls(true);
    startBtn.hidden = true;
    cancelBtn.hidden = false;
    cancelBtn.disabled = false;
    progressLine.hidden = false;

    let log = [];
    try {
      log = await runAll(items, useTabs);
    } catch (error) {
      log.push({ url: "(bulk capture)", status: "error", message: error.message || String(error) });
    } finally {
      running = false;
      startBtn.hidden = false;
      cancelBtn.hidden = true;
      syncModeControls(false);
      renderLog(log, null);
    }

    const done = log.filter((e) => e.status === "done").length;
    const errors = log.filter((e) => e.status === "error").length;
    progressLine.textContent = `Finished: ${done} of ${items.length} captured` +
      (errors ? ` · ${errors} error${errors > 1 ? "s" : ""}` : "") +
      (skipped ? ` · ${skipped} link${skipped > 1 ? "s" : ""} skipped` : "");
    if (log.some((e) => e.status === "cancelled")) showToast(`Bulk capture cancelled (${done} of ${items.length} done)`);
    else if (errors) showToast(`Bulk capture finished with ${errors} error${errors > 1 ? "s" : ""}`, "error");
    else showToast(`Bulk capture finished — ${done}/${items.length} done`, "success");
  });

  cancelBtn.addEventListener("click", () => {
    cancelled = true;
    cancelBtn.disabled = true;
    progressLine.textContent = "Cancelling…";
  });

  $("exitBtn").addEventListener("click", () => {
    if (running && !confirm("A bulk capture is running. Stop it and close?")) return;
    window.close();
  });

  window.addEventListener("beforeunload", (event) => {
    if (running) event.preventDefault();
  });

  // ---------- Start-up ----------

  if (draft) {
    if (bulk.modes.some((m) => m.id === draft.actionType)) actionTypeEl.value = draft.actionType;
    allSameChk.checked = draft.allSame !== false;
    saveMetadataChk.checked = !!draft.saveMetadata;
    if (draft.source === "urls") captureSource.value = "urls";
    pastedUrls.value = draft.pastedUrls || "";
  }

  captureSource.addEventListener("change", () => { saveDraft(); refreshRows().catch((e) => showToast(e.message, "error")); });
  let pasteTimer;
  pastedUrls.addEventListener("input", () => {
    clearTimeout(pasteTimer);
    pasteTimer = setTimeout(() => { saveDraft(); refreshRows().catch(() => {}); }, 250);
  });
  actionTypeEl.addEventListener("change", () => {
    rowsEl.querySelectorAll(".row-mode").forEach((m) => { m.value = actionTypeEl.value; });
    saveDraft();
  });
  allSameChk.addEventListener("change", () => { syncModeControls(false); saveDraft(); });
  saveMetadataChk.addEventListener("change", saveDraft);

  // Click a row's link to go to that tab.
  setupRowTabJump({ rowsEl, isRunning: () => running, notify: (message) => showToast(message), anchorTabId });

  syncModeControls(false);
  refreshRows().catch((error) => {
    progressLine.hidden = false;
    progressLine.textContent = "Couldn't load the capture rows: " + error.message;
  });
})();
