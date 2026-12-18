(() => {
  const onRocketReach = location.origin === "https://rocketreach.co";
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "closed" });
  const style = document.createElement("style");
  style.textContent = [
    ":host { all: initial; position: fixed; inset: auto auto 20px 20px; z-index: 2147483646; }",
    "button { display: block; border: 0; border-radius: 8px; padding: 10px 14px; cursor: pointer;",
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
  button.textContent = onRocketReach ? "Grab and Redirect" : "Search Profiles";
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  root.append(style, button, status);

  function matchesPage() {
    if (onRocketReach) {
      return location.pathname === "/person" && new URLSearchParams(location.search).has("link");
    }
    return /^\/in\/[^/]+/.test(location.pathname);
  }


  // on/off from the popup's Tools tab (Floating Buttons)
  let enabled = true;
  chrome.storage.local.get({ floatingButtons: {} }, ({ floatingButtons }) => { enabled = floatingButtons.rocket !== false; syncButton(); });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.floatingButtons) { enabled = changes.floatingButtons.newValue?.rocket !== false; syncButton(); }
  });

  function syncButton() {
    const visible = enabled && matchesPage();
    if (visible && !host.isConnected) {
      document.body.append(host);
    } else if (!visible && host.isConnected) {
      host.remove();
      status.textContent = "";
    }
  }

  function grabAndRedirect() {
    const id = document.querySelector("[data-profile-card-id]")
      ?.getAttribute("data-profile-card-id")?.trim();
    const slug = document.getElementById("profile-name")?.innerText
      .toLowerCase().replace(/[^a-z0-9\s]/g, "").trim().replace(/\s+/g, "-");
    if (!id || !slug) throw new Error("Could not find a RocketReach profile card.");

    location.assign("https://rocketreach.co/" + slug + "-email_" + encodeURIComponent(id));
  }

  button.addEventListener("click", async () => {
    if (!matchesPage()) return;
    button.disabled = true;
    status.textContent = "";
    try {
      if (onRocketReach) {
        grabAndRedirect();
        return;
      }
      const response = await chrome.runtime.sendMessage({ action: "rocketSearchLinkedIn", pageUrl: location.href });
      if (!response?.ok) throw new Error(response?.error || "Could not open profile search.");
      status.textContent = response.warning || "";
    } catch (error) {
      status.textContent = error.message || "Could not open profile search.";
    } finally {
      button.disabled = false;
    }
  });

  new MutationObserver(syncButton).observe(document.body, { childList: true, subtree: true });
  window.addEventListener("popstate", syncButton);
  syncButton();
})();
