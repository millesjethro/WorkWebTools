window.addEventListener('message', event => {
  if (event.source !== window || event.origin !== location.origin
      || !['gmail-maps-go-start', 'gmail-maps-go-hovercard'].includes(event.data?.type)) return
  chrome.runtime.sendMessage(event.data).catch(() => {})
})
