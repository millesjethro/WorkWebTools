chrome.runtime.onMessage.addListener((message, sender) => {
  if (sender.tab?.id == null
    || !["https://mail.google.com", "https://contacts.google.com"].includes(sender.origin)
    || !["gmail-maps-go-start", "gmail-maps-go-hovercard"].includes(message?.type)
    || typeof message.requestId !== "string" || !/^[a-f0-9-]{36}$/i.test(message.requestId)
    || !Number.isFinite(message.startedAt)) return;

  if (message.type === "gmail-maps-go-hovercard"
    && ((message.id !== null && (typeof message.id !== "string" || !/^\d{21}$/.test(message.id)))
      || typeof message.email !== "string" || !/^[^\s@]+@[^\s@]+$/.test(message.email))) return;
  chrome.tabs.sendMessage(sender.tab.id, message, { frameId: 0 }).catch(() => {});
});
