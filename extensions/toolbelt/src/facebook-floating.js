(() => {
  // Floating "Single Post" button, bottom-right, shown only while the current
  // Facebook page is a photo, video or reel whose post URL can be built.
  const reservedPaths = new Set([
    "events", "friends", "gaming", "groups", "help", "home.php", "login",
    "marketplace", "messages", "notifications", "pages", "photo", "photo.php",
    "photos", "posts", "profile", "profile.php", "reel", "reels", "saved",
    "search", "settings", "share", "stories", "videos", "watch",
  ]);
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "closed" });
  const style = document.createElement("style");
  style.textContent = [
    ":host { all: initial; position: fixed; inset: auto 20px 20px auto; z-index: 2147483646; }",
    "button { display: block; margin-left: auto; border: 0; border-radius: 8px; padding: 10px 14px; cursor: pointer;",
    "  background: #ffd93d; color: #1b1d21; font: 700 13px system-ui, sans-serif;",
    "  box-shadow: 0 4px 12px rgb(0 0 0 / 22%); }",
    "button:hover { background: #ffe676; }",
    "button:focus-visible { outline: 2px solid #1b1d21; outline-offset: -4px; }",
    "button:disabled { cursor: wait; opacity: .8; }",
    "p { margin: 8px 0 0; padding: 8px 12px; border-radius: 6px; background: #232629;",
    "  color: #eceeef; font: 13px system-ui, sans-serif; }",
    "p:empty { display: none; }",
  ].join("\n");

  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Single Post";
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  root.append(style, button, status);

  function profileIdentifier(url) {
    const [first, second] = url.pathname.split("/").filter(Boolean);
    if (first === "profile.php") {
      const id = url.searchParams.get("id");
      return /^\d+$/.test(id ?? "") ? id : null;
    }
    const identifier = first === "profile" ? second : first;
    return /^[\w.]+$/.test(identifier ?? "") && identifier !== "." && identifier !== ".."
      && !reservedPaths.has(identifier.toLowerCase()) ? identifier : null;
  }

  function mediaId(url) {
    const parts = url.pathname.split("/").filter(Boolean);
    const mediaPath = parts.findIndex((part) => ["photo", "photos", "videos", "reel"].includes(part));
    const id = url.searchParams.get("fbid") || url.searchParams.get("v")
      || (mediaPath >= 0 ? parts.at(-1) : "");
    return /^\d+$/.test(id) ? id : "";
  }

  function ownerFromPage(url) {
    const direct = profileIdentifier(url);
    if (direct) return direct;
    const selector = 'h2 a[role="link"], strong a[role="link"], a[attributionsrc*="profile"]';
    const dialog = document.querySelector('[role="dialog"]');
    for (const link of (dialog ?? document).querySelectorAll(selector)) {
      try {
        const ownerUrl = new URL(link.href);
        const owner = /(^|\.)facebook\.com$/i.test(ownerUrl.hostname) && profileIdentifier(ownerUrl);
        if (owner) return owner;
      } catch { /* ignore malformed links */ }
    }
    return null;
  }

  function postUrl() {
    const url = new URL(location.href);
    const id = mediaId(url);
    if (!id) return null;
    const owner = ownerFromPage(url);
    if (!owner) return null;
    const parts = url.pathname.split("/").filter(Boolean);
    const reelOrWatch = parts.includes("reel") || parts[0] === "watch" || url.hostname === "reels.facebook.com";
    return "https://www.facebook.com/" + owner + "/posts/" + id + (reelOrWatch ? "/?comment_id=1" : ":0");
  }


  // on/off from the popup's Tools tab (Floating Buttons)
  let enabled = true;
  chrome.storage.local.get({ floatingButtons: {} }, ({ floatingButtons }) => { enabled = floatingButtons.facebook !== false; syncButton(); });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.floatingButtons) { enabled = changes.floatingButtons.newValue?.facebook !== false; syncButton(); }
  });

  function syncButton() {
    const visible = enabled && !!postUrl();
    if (visible && !host.isConnected) {
      document.body.append(host);
    } else if (!visible && host.isConnected) {
      host.remove();
      status.textContent = "";
    }
  }

  let timer = 0;
  function scheduleSync() {
    clearTimeout(timer);
    timer = setTimeout(syncButton, 300);
  }

  button.addEventListener("click", async () => {
    const url = postUrl();
    if (!url) { syncButton(); return; }
    button.disabled = true;
    status.textContent = "";
    try {
      const response = await chrome.runtime.sendMessage({ action: "facebookOpenPost", url });
      if (!response?.ok) throw new Error(response?.error || "Could not open the post.");
    } catch (error) {
      status.textContent = error.message || "Could not open the post.";
    } finally {
      button.disabled = false;
    }
  });

  new MutationObserver(scheduleSync).observe(document.body, { childList: true, subtree: true });
  window.addEventListener("popstate", scheduleSync);
  syncButton();
})();
