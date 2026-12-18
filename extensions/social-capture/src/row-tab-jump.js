// row-tab-jump.js
// Bulk Mode: click a row's link (or press Enter on it) to go to that exact
// tab. With "Open tabs" it is the row's own tab; with "Paste URLs" it is an
// open tab showing that same link, if there is one. Used by batch.html and
// highlights-bulk.html.
//
// setupRowTabJump({ rowsEl, isRunning, notify, anchorTabId })
//   rowsEl      the element holding the .row elements
//   isRunning() true while a bulk capture is running (switching tabs then
//               would interrupt it, so the jump is refused)
//   notify(msg) shows a short message on the page
//   anchorTabId optional tab whose window is searched first for pasted links

(() => {
  "use strict";

  function sameLink(a, b) {
    const strip = (value) => {
      try {
        const u = new URL(value);
        u.hash = "";
        return u.href.replace(/\/$/, "");
      } catch {
        return String(value || "").trim().replace(/\/$/, "");
      }
    };
    return strip(a) === strip(b);
  }

  async function tabForLink(url, anchorTabId) {
    const tabs = await chrome.tabs.query({});
    const matches = tabs.filter((tab) => tab.url && sameLink(tab.url, url));
    if (!matches.length) return null;
    let anchorWindowId = null;
    if (anchorTabId != null) {
      anchorWindowId = (await chrome.tabs.get(anchorTabId).catch(() => null))?.windowId ?? null;
    }
    return matches.find((tab) => tab.windowId === anchorWindowId)
      || matches.find((tab) => tab.active)
      || matches[0];
  }

  async function goToTab(tab) {
    await chrome.tabs.update(tab.id, { active: true });
    await chrome.windows.update(tab.windowId, { focused: true });
  }

  window.setupRowTabJump = function setupRowTabJump({ rowsEl, isRunning, notify, anchorTabId = null }) {
    let busy = false;

    async function jump(row) {
      if (busy) return;
      if (isRunning()) {
        notify("Can't switch tabs while a bulk capture is running.");
        return;
      }
      const url = row.querySelector(".url-input")?.value;
      if (!url) return;
      busy = true;
      try {
        let tab = null;
        if (row.dataset.tabId) {
          tab = await chrome.tabs.get(Number(row.dataset.tabId)).catch(() => null);
          if (!tab) {
            notify("That tab was closed.");
            return;
          }
        } else {
          tab = await tabForLink(url, anchorTabId);
          if (!tab) {
            notify("This link isn't open in a tab.");
            return;
          }
        }
        await goToTab(tab);
      } catch (error) {
        notify("Couldn't switch to that tab: " + (error?.message || error));
      } finally {
        busy = false;
      }
    }

    function decorate(input) {
      if (input.dataset.tabJump) return;
      input.dataset.tabJump = "1";
      input.title = "Click to go to this tab";
      input.setAttribute("aria-description", "Press Enter to go to this tab");
    }

    rowsEl.querySelectorAll(".url-input").forEach(decorate);
    new MutationObserver(() => rowsEl.querySelectorAll(".url-input").forEach(decorate))
      .observe(rowsEl, { childList: true, subtree: true });

    rowsEl.addEventListener("click", (event) => {
      const input = event.target.closest(".url-input");
      const row = input?.closest(".row");
      if (row && rowsEl.contains(row)) jump(row);
    });
    rowsEl.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      const input = event.target.closest(".url-input");
      const row = input?.closest(".row");
      if (row && rowsEl.contains(row)) {
        event.preventDefault();
        jump(row);
      }
    });
  };
})();
