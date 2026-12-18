(() => {
  const records = new Map();
  let visible = true, scheduled = false;
  const cls = 'maps-exact-review-date';
  const styleId = 'maps-exact-review-date-style';
  const reviewHeader = 'div.DU9Pgb';
  const reviewCard = '[data-review-id], [data-reviewid], .jftiEf';
  const responseHeader = 'div[aria-label="Google Maps"] > div:nth-of-type(9) > div:nth-of-type(10)'
    + ' > div > div > div:nth-of-type(1) > div:nth-of-type(4) > div > div:nth-of-type(1) > div > div > div'
    + ' > div:nth-of-type(4) > div > div > div:nth-of-type(3) > div:nth-of-type(5) > div:nth-of-type(1)';
  const normalize = s => String(s || '').replace(/\s+/g,' ').trim().toLowerCase();
  const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  const format = timestamp => dateFormat.format(timestamp / 1000);

  function ensureStyles() {
    if (document.getElementById(styleId)) return;
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `
      .${cls} {
        display: inline-flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        max-width: calc(100% - 8px);
        margin-left: 8px;
        vertical-align: middle;
      }
      .${cls}__dot {
        font-size: 14px;
        line-height: 1;
        opacity: .65;
      }
      .${cls}__pill {
        position: relative;
        display: inline-flex;
        align-items: center;
        box-sizing: border-box;
        max-width: 100%;
        min-height: 24px;
        padding: 4px 10px;
        border-radius: 999px;
        border: 1px solid rgba(255,255,255,.30);
        background: linear-gradient(180deg, rgba(255,255,255,.34), rgba(255,255,255,.14));
        box-shadow:
          inset 0 1px 0 rgba(255,255,255,.38),
          inset 0 -1px 0 rgba(255,255,255,.08),
          0 8px 18px rgba(0,0,0,.12),
          0 2px 4px rgba(0,0,0,.08);
        backdrop-filter: blur(10px) saturate(140%);
        -webkit-backdrop-filter: blur(10px) saturate(140%);
        color: inherit;
        font: inherit;
        font-size: 12px;
        font-weight: 600;
        letter-spacing: .1px;
        overflow: hidden;
      }
      button.${cls}__pill {
        appearance: none;
        text-align: start;
        cursor: pointer;
      }
      button.${cls}__pill:focus-visible {
        outline: 2px solid currentColor;
        outline-offset: 2px;
      }
      .${cls}__pill::before {
        content: '';
        position: absolute;
        left: 1px;
        right: 1px;
        top: 1px;
        height: 48%;
        border-radius: 999px;
        background: linear-gradient(180deg, rgba(255,255,255,.55), rgba(255,255,255,0));
        pointer-events: none;
      }
    `;
    document.documentElement.appendChild(style);
  }

  function match(header) {
    const candidates = [...records.values()];
    const card = header.closest(reviewCard);
    const id = card?.getAttribute('data-review-id') || card?.getAttribute('data-reviewid');
    if (id && records.has(id)) return records.get(id);
    let scope = card || header;
    for (let i = 0; scope && i < 5; i++, scope = scope.parentElement) {
      if (scope.querySelectorAll(reviewHeader).length > 1) break;
      const links = [...scope.querySelectorAll('a[href*="/maps/contrib/"]')];
      const byContributor = candidates.filter(r => links.some(a => a.href.includes('/maps/contrib/' + r.contributor)));
      const byName = candidates.filter(r => normalize(scope.textContent).includes(normalize(r.author)));
      const possible = byContributor.length ? byContributor : byName;
      if (possible.length === 1) return possible[0];
      if (possible.length > 1) {
        const exact = possible.filter(r => r.text && normalize(scope.textContent).includes(normalize(r.text)));
        if (exact.length === 1) return exact[0];
      }
      if (card) break;
    }
    return null;
  }

  function findResponseHeader(header, exactHeader) {
    const card = header.closest(reviewCard);
    const scopes = card ? [card] : [];
    if (!card) {
      let scope = header.parentElement;
      for (let depth = 0; scope && depth < 5; depth++, scope = scope.parentElement) {
        if (scope.querySelectorAll(reviewHeader).length !== 1) break;
        scopes.push(scope);
      }
    }

    for (const scope of scopes) {
      if (exactHeader && scope.contains(exactHeader)) return exactHeader;
      const reply = scope.querySelector('div.CDe7pd');
      if (reply) return reply.querySelector(':scope > div:first-of-type') ?? reply;
    }
    return null;
  }

  function getLabel(target, kind) {
    let label = target.querySelector(`:scope > .${cls}[data-kind="${kind}"]`);
    if (!label) {
      label = document.createElement('span');
      label.className = cls;
      label.dataset.kind = kind;
      label.innerHTML = `<span class="${cls}__dot" aria-hidden="true">•</span><span class="${cls}__pill"></span>`;
      target.appendChild(label);
    }
    return label;
  }

  function setLabelText(label, text) {
    const pill = label.querySelector(`.${cls}__pill`);
    if (pill.textContent !== text) pill.textContent = text;
    label.title = text;
  }

  function updateReviewLabel(label, review) {
    if (label.dataset.reviewId !== review.id) {
      label.dataset.reviewId = review.id;
      label.dataset.dateView = 'created';
    }
    const hasEdit = Boolean(review.editedAt);
    let pill = label.querySelector(`.${cls}__pill`);
    if (hasEdit !== (pill.tagName === 'BUTTON')) {
      const replacement = document.createElement(hasEdit ? 'button' : 'span');
      replacement.className = pill.className;
      if (hasEdit) {
        replacement.type = 'button';
        replacement.setAttribute('aria-live', 'polite');
        replacement.addEventListener('click', event => {
          event.stopPropagation();
          label.dataset.dateView = label.dataset.dateView === 'edited' ? 'created' : 'edited';
          schedule();
        });
      }
      pill.replaceWith(replacement);
      pill = replacement;
    }
    if (!hasEdit) label.dataset.dateView = 'created';
    const edited = label.dataset.dateView === 'edited';
    setLabelText(label, format(edited ? review.editedAt : review.timestamp));
    if (hasEdit) pill.title = edited ? 'Show created date' : 'Show edited date';
  }

  function render() {
    scheduled = false;
    ensureStyles();
    const shown = new Set();
    if (visible) {
      const exactHeader = document.querySelector(responseHeader);
      for (const header of document.querySelectorAll(reviewHeader)) {
        const review = match(header);
        if (!review) continue;
        const label = getLabel(header, 'review');
        updateReviewLabel(label, review);
        shown.add(label);

        if (!review.responseAt) continue;
        const replyHeader = findResponseHeader(header, exactHeader);
        if (!replyHeader) continue;
        const response = getLabel(replyHeader, 'response');
        setLabelText(response, `Response: ${format(review.responseAt)}`);
        shown.add(response);
      }
    }
    for (const label of document.querySelectorAll('.' + cls)) {
      if (!shown.has(label)) label.remove();
    }
  }

  function schedule() {
    if (!scheduled) {
      scheduled = true;
      requestAnimationFrame(render);
    }
  }

  window.addEventListener('message', event => {
    if (event.source !== window || event.origin !== location.origin || event.data?.type !== 'MAPS_REVIEW_DATE_RESPONSE' || typeof event.data.body !== 'string') return;
    try {
      for (const r of parseMapsReviewDates(event.data.body)) records.set(r.id, r);
      schedule();
    } catch {}
  });

  chrome.storage.local.get({toolbeltMapsReviewDates:true}, v => {
    visible = v.toolbeltMapsReviewDates !== false;
    schedule();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.toolbeltMapsReviewDates) {
      visible = changes.toolbeltMapsReviewDates.newValue !== false;
      schedule();
    }
  });

  new MutationObserver(schedule).observe(document, {childList:true, subtree:true, characterData:true});
})();
