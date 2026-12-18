(function () {
  "use strict";

  // Matches "https://", "http://" and the typo'd "https//:" / "https//" forms.
  const START_RE = /https?:?\/\/:?/gi;
  // A 2nd protocol right after one of these chars belongs to the SAME url
  // (e.g. ?redirect=https://x.com, web.archive.org/web/2020/https://x.com).
  const NO_SPLIT_AFTER = "/=?&:#%";
  const TRAILING_PUNCT = ".,;:!?'\"”’>";
  const PAIRS = { ")": "(", "]": "[", "}": "{" };

  function cleanTrailing(s) {
    for (;;) {
      const last = s.slice(-1);
      if (!last) return s;
      if (TRAILING_PUNCT.includes(last)) {
        s = s.slice(0, -1);
      } else if (PAIRS[last]) {
        const open = (s.match(new RegExp("\\" + PAIRS[last], "g")) || []).length;
        const close = (s.match(new RegExp("\\" + last, "g")) || []).length;
        if (close > open) s = s.slice(0, -1);
        else return s;
      } else {
        return s;
      }
    }
  }

  // Returns [{start, end, url}] for every URL in `text`, splitting URLs that
  // are glued together (https://a.comhttps://b.com -> two links).
  function extractUrls(text) {
    const out = [];
    const chunkRe = /\S+/g;
    let m;
    while ((m = chunkRe.exec(text))) {
      const chunk = m[0];
      const base = m.index;

      const starts = [];
      START_RE.lastIndex = 0;
      let s;
      while ((s = START_RE.exec(chunk))) {
        const after = chunk[s.index + s[0].length];
        if (!after || !/[a-z0-9\[]/i.test(after)) continue; // no host follows
        if (starts.length > 0 && NO_SPLIT_AFTER.includes(chunk[s.index - 1] || "")) {
          continue; // part of the previous URL
        }
        starts.push({ index: s.index, len: s[0].length });
      }

      starts.forEach((st, i) => {
        const limit = i + 1 < starts.length ? starts[i + 1].index : chunk.length;
        const scheme = chunk.slice(st.index, st.index + st.len).toLowerCase().startsWith("https")
          ? "https://"
          : "http://";
        const body = cleanTrailing(chunk.slice(st.index + st.len, limit));
        if (!body) return;
        const url = scheme + body;
        try {
          new URL(url);
        } catch (e) {
          return;
        }
        out.push({
          start: base + st.index,
          end: base + st.index + st.len + body.length,
          url,
        });
      });
    }
    return out;
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { extractUrls };
  }
  if (typeof document === "undefined" || typeof chrome === "undefined") return;

  // ---------- DOM highlighting ----------
  const SKIP_TAGS = new Set([
    "SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT",
    "OPTION", "IFRAME", "CANVAS", "SVG", "TEMPLATE",
  ]);
  const QUICK_RE = /https?:?\/\/:?/i;

  function skipNode(node) {
    for (let el = node.parentElement; el; el = el.parentElement) {
      if (SKIP_TAGS.has(el.tagName.toUpperCase())) return true;
      if (el.classList && el.classList.contains("uo-link")) return true;
      if (el.isContentEditable) return true;
    }
    return false;
  }

  function processTextNode(node) {
    const text = node.nodeValue;
    if (!text || !QUICK_RE.test(text) || skipNode(node)) return;
    const found = extractUrls(text);
    if (!found.length) return;

    const frag = document.createDocumentFragment();
    let pos = 0;
    for (const f of found) {
      if (f.start > pos) frag.appendChild(document.createTextNode(text.slice(pos, f.start)));
      const span = document.createElement("span");
      span.className = "uo-link";
      span.dataset.uoUrl = f.url;
      span.title = "Open in new tab: " + f.url;
      span.textContent = text.slice(f.start, f.end);
      frag.appendChild(span);
      pos = f.end;
    }
    if (pos < text.length) frag.appendChild(document.createTextNode(text.slice(pos)));
    node.parentNode.replaceChild(frag, node);
  }

  function scan(root) {
    if (!root) return;
    if (root.nodeType === Node.TEXT_NODE) return processTextNode(root);
    if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;
    if (root.nodeType === Node.ELEMENT_NODE && SKIP_TAGS.has(root.tagName.toUpperCase())) return;

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(processTextNode);
  }

  let enabled = true;

  function unwrapAll() {
    document.querySelectorAll(".uo-link").forEach((el) => {
      const parent = el.parentNode;
      if (!parent) return;
      parent.replaceChild(document.createTextNode(el.textContent), el);
      parent.normalize();
    });
  }

  const pending = new Set();
  let timer = null;
  const observer = new MutationObserver((mutations) => {
    for (const mu of mutations) {
      if (mu.type === "characterData") pending.add(mu.target);
      else mu.addedNodes.forEach((n) => pending.add(n));
    }
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      observer.disconnect(); // don't react to our own edits
      const batch = Array.from(pending);
      pending.clear();
      batch.forEach((n) => n.isConnected && scan(n));
      observe();
    }, 200);
  });
  function observe() {
    observer.observe(document.body || document.documentElement, {
      childList: true, subtree: true, characterData: true,
    });
  }

  function openUrls(urls) {
    if (!enabled) return;
    try {
      chrome.runtime.sendMessage({ action: "openUrl", urls });
    } catch (e) {
      // extension was reloaded; page needs a refresh
    }
  }

  // Click a highlighted URL -> new tab beside this one.
  document.addEventListener(
    "click",
    (event) => {
      if (!enabled) return;
      const el = event.target && event.target.closest && event.target.closest(".uo-link");
      if (!el) return;
      event.preventDefault();
      event.stopPropagation();
      openUrls([el.dataset.uoUrl]);
    },
    true
  );

  // Shift+C still opens whatever URL(s) are selected.
  document.addEventListener(
    "keydown",
    (event) => {
      if (!enabled) return;
      if (!event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key.toLowerCase() !== "c") return;
      const t = event.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA)$/.test(t.tagName))) return;
      const sel = window.getSelection();
      const text = sel ? sel.toString() : "";
      if (!text.trim()) return;
      let urls = extractUrls(text).map((f) => f.url);
      if (!urls.length) {
        const bare = text.replace(/\s+/g, "");
        if (/^(www\.|[\w-]+(\.[\w-]+)+\.[a-z]{2,}|[\w-]+\.[a-z]{2,})(\/.*)?$/i.test(bare)) {
          urls = ["https://" + bare];
        }
      }
      if (!urls.length) return;
      event.preventDefault();
      event.stopPropagation();
      openUrls(urls);
    },
    true
  );

  function turnOn() {
    enabled = true;
    scan(document.body);
    observe();
  }
  function turnOff() {
    enabled = false;
    observer.disconnect();
    pending.clear();
    if (timer) { clearTimeout(timer); timer = null; }
    unwrapAll();
  }

  chrome.storage.sync.get({ enabled: true }, (s) => {
    if (s.enabled) turnOn();
    else enabled = false;
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync" || !changes.enabled) return;
    if (changes.enabled.newValue) turnOn();
    else turnOff();
  });
})();
