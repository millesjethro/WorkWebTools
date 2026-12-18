(() => {
  const matches = url => { try { const u = new URL(url, location.href); return u.origin === location.origin && u.pathname === '/maps/timeline/_rpc/pc'; } catch { return false; } };
  const emit = (url, body) => { if (matches(url) && typeof body === 'string') window.postMessage({type:'MAPS_REVIEW_DATE_RESPONSE', body}, location.origin); };
  const originalFetch = window.fetch;
  window.fetch = function(...args) {
    const result = originalFetch.apply(this,args);
    const url = args[0]?.url ?? args[0];
    if (matches(url)) result.then(r => r.clone().text().then(t => emit(r.url || url,t))).catch(()=>{});
    return result;
  };
  const open = XMLHttpRequest.prototype.open, send = XMLHttpRequest.prototype.send;
  const urls = new WeakMap();
  XMLHttpRequest.prototype.open = function(method,url,...rest) { urls.set(this,url); return open.call(this,method,url,...rest); };
  XMLHttpRequest.prototype.send = function(...args) {
    if (matches(urls.get(this))) this.addEventListener('load', () => { try { emit(this.responseURL || urls.get(this), this.responseType === 'json' ? JSON.stringify(this.response) : this.responseText); } catch {} }, {once:true});
    return send.apply(this,args);
  };
})();
