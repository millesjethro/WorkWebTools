(() => {
  // Copy profile URL buttons in the case sidebar.
  // URLs are saved per case in chrome.storage.local ("case:<caseId>" -> { urls: { networkPath: url }, updated }),
  // so the buttons appear at once on the next visit. Each network is still re-read once per page load in the
  // background, and a changed or removed profile link updates the saved copy.
  const profileSection = "#profile_link > div:nth-of-type(2)";
  const networkRoute = /^(?<path>\/webform\/(?<caseId>[^/]+)\/networks\/[^/]+)(?<edit>\/edit)?\/?$/;
  const feedbackIcons = {
    idle: "M6 5V3h7v8h-2 M3 6h7v7H3z",
    copied: "m3.5 8 3 3 6-6",
    retry: "M8 4v5 M8 12h.01",
  };
  const storageKey = id => "case:" + id;
  const results = new Map();          // network path -> { url, fresh, pending }
  const controls = new Map();
  let caseId;
  let loadedCase = null;              // the case whose saved URLs have been read from storage
  let inFlight = 0;
  let nextPosition = 0;
  let scheduled = false;
  let saveTimer = 0;
  // Another Copy button on the same row (Toolbelt, or an older RTS loaded as a separate extension): RTS steps aside,
  // because two buttons cannot share the row's anchor and the loser drops below the network name.
  const FOREIGN_COPY = '.toolbelt-profile-copy, .rts-profile-copy';
  const foreignCopy = anchor => [...(anchor.parentElement?.children || [])].some(el => el.matches(FOREIGN_COPY));

  function profileUrl(root, pageUrl) {
    const href = root.querySelector(profileSection + " > a[href]")?.getAttribute("href")?.trim();
    if (!href || href.startsWith("#")) return null;
    try {
      const url = new URL(href, pageUrl);
      return /^https?:$/.test(url.protocol) ? url.href : null;
    } catch {
      return null;
    }
  }

  // ---- saved URLs ----
  async function loadCase(id) {
    let saved = {};
    try {
      saved = (await chrome.storage.local.get(storageKey(id)))[storageKey(id)]?.urls || {};
    } catch {
      // Storage unavailable (e.g. the extension was reloaded): work from live reads only.
    }
    if (id !== caseId) return;
    let differs = false;
    for (const [path, url] of Object.entries(saved)) {
      if (!results.has(path)) results.set(path, { url, fresh: false, pending: false });
    }
    for (const [path, entry] of results) if (entry.fresh && (saved[path] ?? null) !== entry.url) differs = true;
    loadedCase = id;
    if (differs) queueSave();             // a live read finished before the saved copy came in
    schedule();
  }

  function setUrl(path, url) {
    const entry = results.get(path) || { url: null, fresh: false, pending: false };
    const changed = entry.url !== url;
    entry.url = url;
    entry.fresh = true;
    results.set(path, entry);
    if (changed && loadedCase === caseId) queueSave();
  }

  function queueSave() {
    clearTimeout(saveTimer);
    const id = caseId;
    saveTimer = setTimeout(async () => {
      if (id !== caseId || !id) return;
      const urls = {};
      for (const [path, entry] of results) if (entry.url) urls[path] = entry.url;
      try {
        if (Object.keys(urls).length) await chrome.storage.local.set({ [storageKey(id)]: { urls, updated: Date.now() } });
        else await chrome.storage.local.remove(storageKey(id));
      } catch {
        // Not saved this time; the next change tries again.
      }
    }, 400);
  }

  // ---- live read of one network page ----
  async function readNetwork(path) {
    inFlight++;
    const entry = results.get(path) || { url: null, fresh: false, pending: false };
    entry.pending = true;
    results.set(path, entry);
    try {
      const response = await fetch(path, {
        credentials: "same-origin",
        signal: AbortSignal.timeout(10000),
      });
      if (response.ok && new URL(response.url).origin === location.origin) {
        const page = new DOMParser().parseFromString(await response.text(), "text/html");
        // Only a real network page may change the saved URL (a login or error page must not wipe it).
        if (page.querySelector('#profile_link, [id="webformSection"]')) setUrl(path, profileUrl(page, response.url));
      }
    } catch {
      // A failed read keeps the saved URL, if there is one.
    } finally {
      entry.pending = false;
      entry.fresh = true;               // read once per page load, success or not
      inFlight--;
      schedule();
    }
  }

  // ---- buttons ----
  const resizeObserver = new ResizeObserver(schedule);

  function detachCheck(control) {
    if (!control.check) return;
    control.check.classList.remove("sdc-rts-copy-anchor");
    control.check.style.removeProperty("--sdc-rts-copy-position");
    resizeObserver.unobserve(control.check);
    resizeObserver.unobserve(control.status);
  }

  function removeControl(anchor) {
    const control = controls.get(anchor);
    detachCheck(control);
    resizeObserver.unobserve(anchor);
    control.button.remove();
    controls.delete(anchor);
  }

  function setCopyFeedback(button, state, label) {
    button.querySelector("path").setAttribute("d", feedbackIcons[state]);
    button.setAttribute("aria-label", label);
    button.title = label;
  }

  function showControl(anchor, check, url) {
    let control = controls.get(anchor);
    if (!control) {
      const position = "--sdc-rts-copy-" + ++nextPosition;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "sdc-rts-copy";
      button.innerHTML = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">'
        + '<path fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      setCopyFeedback(button, "idle", "Copy profile URL");
      button.style.setProperty("position-anchor", position);
      control = { position, button, url, feedback: 0 };
      controls.set(anchor, control);
      resizeObserver.observe(anchor);

      button.addEventListener("click", async (event) => {
        event.stopPropagation();
        event.preventDefault();
        const feedback = ++control.feedback;
        let copied = false;
        try {
          await navigator.clipboard.writeText(control.url);
          copied = true;
        } catch {
          // Show the retry state if clipboard access fails.
        }
        if (feedback !== control.feedback) return;
        setCopyFeedback(button, copied ? "copied" : "retry", copied ? "Profile URL copied" : "Copy failed. Try again.");
        setTimeout(() => {
          if (feedback !== control.feedback) return;
          setCopyFeedback(button, "idle", "Copy profile URL");
        }, 1400);
      });
    }
    control.url = url;
    if (control.check !== check) {
      detachCheck(control);
      control.check = check;
      control.status = check.parentElement;
      check.classList.add("sdc-rts-copy-anchor");
      check.style.setProperty("--sdc-rts-copy-position", control.position);
      resizeObserver.observe(check);
      resizeObserver.observe(control.status);
    }
    if (anchor.nextElementSibling !== control.button) anchor.after(control.button);

    const nextStatus = check.nextElementSibling;
    const rightEdge = (nextStatus || anchor).getBoundingClientRect();
    const rightLimit = nextStatus ? rightEdge.left : rightEdge.right;
    const space = rightLimit - check.getBoundingClientRect().right;
    control.button.dataset.side = space >= control.button.offsetWidth ? "right" : "left";
  }

  function refresh() {
    scheduled = false;
    const currentCase = /^\/webform\/([^/]+)(?:\/|$)/.exec(location.pathname)?.[1];
    if (currentCase !== caseId) {
      results.clear();
      caseId = currentCase;
      loadedCase = null;
      clearTimeout(saveTimer);
      if (currentCase) void loadCase(currentCase);
    }
    const shown = new Set();
    const urlCounts = new Map();
    const currentNetwork = networkRoute.exec(location.pathname)?.groups;
    if (currentNetwork && !currentNetwork.edit && document.querySelector(profileSection)) {
      const url = profileUrl(document, location.href);
      if (results.get(currentNetwork.path)?.url !== url || !results.get(currentNetwork.path)?.fresh) setUrl(currentNetwork.path, url);
    }

    if (currentCase) {
      for (const anchor of document.querySelectorAll('[id^="category"] > ul > li > a[href]')) {
        if (!/^category\d+$/.test(anchor.parentElement.parentElement.parentElement.id)) continue;
        const network = anchor.origin === location.origin && networkRoute.exec(anchor.pathname)?.groups;
        if (!network || network.caseId !== currentCase) continue;
        const check = anchor.querySelector(":scope > div > div:nth-of-type(2) > div:nth-of-type(1)");
        if (!check) continue;
        const { path } = network;
        const cached = results.get(path);
        if (cached?.url && !foreignCopy(anchor)) {
          showControl(anchor, check, cached.url);
          shown.add(anchor);
          urlCounts.set(cached.url, (urlCounts.get(cached.url) ?? 0) + 1);
        }
        // Re-read each network once per page load, after the saved URLs are in, at most 4 at a time.
        if (loadedCase === currentCase && !cached?.fresh && !cached?.pending && inFlight < 4) void readNetwork(path);
      }
    }

    for (const [anchor, control] of controls) {
      if (!shown.has(anchor)) {
        removeControl(anchor);
        continue;
      }

      const duplicate = urlCounts.get(control.url) > 1;
      control.button.toggleAttribute("data-duplicate", duplicate);
      if (duplicate) {
        control.button.setAttribute("aria-description", "This profile URL also appears in another row.");
      } else {
        control.button.removeAttribute("aria-description");
      }
    }
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(refresh);
  }

  // Clear Data in the popup (or another tab saving this case): reload this case's saved copy.
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !caseId || !(storageKey(caseId) in changes)) return;
    const urls = changes[storageKey(caseId)].newValue?.urls || {};
    for (const [path, entry] of results) if (!entry.fresh && !(path in urls)) results.delete(path);
    for (const [path, url] of Object.entries(urls)) {
      const entry = results.get(path);
      if (!entry) results.set(path, { url, fresh: false, pending: false });
      else if (!entry.fresh) entry.url = url;
    }
    schedule();
  });

  new MutationObserver(schedule).observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["href", "id"],
  });
  window.addEventListener("popstate", schedule);
  schedule();
})();
