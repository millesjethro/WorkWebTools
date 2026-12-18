// Opens each URL in a new tab placed directly beside the sender's tab.
// Settings (chrome.storage.sync): enabled (bool), switchToTab (bool).
chrome.runtime.onMessage.addListener((message, sender) => {
  if (message.action !== "openUrl") return;

  const urls = Array.isArray(message.urls)
    ? message.urls
    : message.url
    ? [message.url]
    : [];
  if (!urls.length) return;

  chrome.storage.sync.get({ enabled: true, switchToTab: false }, (s) => {
    if (!s.enabled) return;
    const tab = sender.tab;
    urls.forEach((url, i) => {
      const props = { url, active: s.switchToTab && i === 0 };
      if (tab) {
        props.index = tab.index + 1 + i;
        props.openerTabId = tab.id;
      }
      chrome.tabs.create(props);
    });
  });
});
