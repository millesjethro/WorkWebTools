// Runs inside the Social Media Report Builder case page.
// Reads every category in the left sidebar (Social Networks, Online Commerce, and
// any category added later) and every network under it, including repeats such
// as two Facebook entries added with "Add network".
function scanNetworks() {
  const caseMatch = location.pathname.match(/\/webform\/(\d+)/);
  const networks = [];

  document.querySelectorAll('div.collapse[id^="category"]').forEach((col) => {
    const header = col.parentElement.querySelector(':scope > div .text-truncate');
    const category = header ? header.textContent.trim() : '';
    // Skip the "Data" category (div#category17) entirely.
    if (col.id === 'category17' || /^data$/i.test(category)) return;

    col.querySelectorAll('a.nav-link[href*="/networks/"]').forEach((a) => {
      // Ignore any "(BA)" tag in the name, so "Facebook (BA)" counts as "Facebook".
      let name = (a.querySelector('.text-truncate')?.textContent || a.title || '')
        .replace(/\(\s*BA\s*\)/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
      // Drop numbers the case site adds ("Facebook 2", "Facebook (2)", "2. Facebook"),
      // so a main site isn't taken for another one. "411" and "123 People" stay.
      for (let i = 0; i < 3; i++) {
        const next = name.replace(/^\d+\s*[.)\-:]\s*(?=\D)/, '')
          .replace(/(?<=\D)\s*(#\s*\d+|\(\s*\d+\s*\)|\[\s*\d+\s*\]|-\s*\d+|\d+)\s*$/, '').trim();
        if (next === name || !next) break;
        name = next;
      }
      const tipEls = [...a.querySelectorAll('[data-bs-original-title]')];
      const tips = tipEls.map((e) => e.getAttribute('data-bs-original-title'));
      // Read the colour of the status mark from its classes:
      // green = bg-success-soft / text-success, yellow = warning, grey = secondary.
      const markClasses = tipEls[0]
        ? tipEls[0].className + ' ' + (tipEls[0].querySelector('span')?.className || '')
        : '';
      let mark = 'grey';
      if (/success|green/.test(markClasses)) mark = 'green';
      else if (/warning|yellow/.test(markClasses)) mark = 'yellow';
      if (mark === 'grey') return; // only green and yellow networks are kept
      networks.push({
        mark,
        status: mark === 'green' ? 'Match' : 'Possible Match',
        category,
        name,
        networkId: a.getAttribute('href').split('/networks/')[1],
        url: new URL(a.getAttribute('href'), location.origin).href,
        match: tips[0] || '',        // "Match found" / "No match found"
        assessment: tips[1] || ''    // e.g. "No assessment"
      });
    });
  });

  // Label repeats: first is "Facebook", then "Facebook #2", "Facebook #3", ...
  const seen = {};
  networks.forEach((n) => {
    seen[n.name] = (seen[n.name] || 0) + 1;
    n.instance = seen[n.name];
    n.label = n.instance === 1 ? n.name : `${n.name} #${n.instance}`;
  });

  return {
    caseId: caseMatch ? caseMatch[1] : null,
    // the subject's name, from the case page's header
    subject: (document.querySelector('div#js-webform:nth-of-type(2) > div:nth-of-type(3) > div > div:nth-of-type(2) > h1') ||
      document.querySelector('#js-webform h1') || document.querySelector('h1, h2, h3, h4'))?.textContent.replace(/\s+/g, ' ').trim() || '',
    scannedAt: new Date().toISOString(),
    networks
  };
}

// Reads the "Profile Summary" box on a network page
// (…/webform/{Case_Number}/networks/{Network_ID}).
//
// Line 1 -> finding: the bold label, e.g. "Identified Account",
//           "Possible Identified Business Page". A line 1 that is itself
//           "Match found by…" (no label) is an account. Any other line 1 that is
//           not bold is a public post / photo / video, named from its words.
// Line 2 -> identifiers: the sentence that starts "Match found by" or
//           "Possible match found by", up to the first full stop, with its links.
function parseProfileSummary(doc = document) {
  const box = doc.querySelector('#profile_summary .rich-text');
  if (!box) { const url = readProfileUrl(doc); return url ? { finding: '', findingLine: '', identifiers: '', identifiersHtml: '', links: [], matches: [], profileUrl: url } : null; }

  const lines = [...box.querySelectorAll('p, li, div')]
    .filter((p) => !p.querySelector('p, li, div'))      // innermost blocks only
    .filter((p) => p.textContent.replace(/\u00a0/g, ' ').trim() !== '');
  if (!lines.length) return { finding: '', findingLine: '', identifiers: '', identifiersHtml: '', links: [], matches: [], profileUrl: readProfileUrl(doc) };

  // ---- Line 1: what was found
  const first = lines[0];
  const firstText = clean(first.textContent);
  let finding = '';
  const bold = first.querySelector('strong, b');
  if (/^(possible\s+)?match\s+found\s+by\b/i.test(firstText)) {
    // only a "Match found by" line, with no label above it: an account (Progressive and others write accounts this way)
    finding = /^possible/i.test(firstText) ? 'Possible Identified Account' : 'Identified Account';
  } else if (bold && firstText.startsWith(clean(bold.textContent))) {
    finding = clean(bold.textContent).replace(/:\s*$/, '');
  } else {
    const kinds = [];
    if (/\bposts?\b/i.test(firstText)) kinds.push('Post');
    if (/\bphotos?\b|\bpictures?\b|\bimages?\b/i.test(firstText)) kinds.push('Photo');
    if (/\bvideos?\b|\breels?\b/i.test(firstText)) kinds.push('Video');
    finding = kinds.length ? 'Public ' + kinds.join(', ') : 'Public Post, Photo, Video';
  }

  // ---- Line 2: how it was matched
  const isIdLine = (p) => /^(possible\s+)?match\s+found\s+by\b/i.test(clean(p.textContent));
  const idLine = lines.find(isIdLine);
  const first2 = idLine ? readIds(idLine) : { identifiers: '', identifiersHtml: '', links: [] };
  const { identifiers, identifiersHtml, links } = first2;

  // ---- Every match line, with the short lines (site names) under it.
  // Used for Google, whose summary can list several "Match found by" /
  // "Possible match found by" lines, each followed by one site per line.
  const matches = [];
  let cur = null;
  // a block can hold several lines split by <br>; treat each as its own line
  const segs = lines.flatMap((p) => lineHtml(p, true).split('\n').map((h) => {
    const t = doc.createElement('div');
    t.innerHTML = h;
    return t;
  })).filter((p) => clean(p.textContent) !== '');
  // Google can also list business websites inside its summary:
  //   "Identified [2nd] Business Website: https://…" then its own "Match found by…" line.
  const isBizHead = (p) => /^(possible\s+)?identified\s+(\d+\w*\s+)?business\s+website\b/i.test(clean(p.textContent));
  let biz = null;
  for (const p of segs) {
    if (isBizHead(p)) {
      const a = p.querySelector('a[href^="http"]');
      const m = clean(p.textContent).match(/(https?:\/\/|www\.)\S+/i);
      biz = { possible: /^possible/i.test(clean(p.textContent)), website: a ? a.getAttribute('href').trim() : m ? m[0] : '' };
      cur = null;
    } else if (isIdLine(p)) {
      cur = { possible: /^possible/i.test(clean(p.textContent)), ...readIds(p), sites: [] };
      if (biz) { cur.kind = 'business'; cur.website = biz.website; cur.possible ||= biz.possible; }
      matches.push(cur);
      if (biz) cur = null;  // a business website has no list of sites under it
      biz = null;
    } else if (cur && clean(p.textContent).split(' ').length <= 4) {
      cur.sites.push({ text: clean(p.textContent), html: lineHtml(p).trim() });
    } else {
      cur = null; // a full sentence ends the list of sites
    }
  }

  return { finding, findingLine: firstText, identifiers, identifiersHtml, links, matches, profileUrl: readProfileUrl(doc) };

  // The sentence that starts "Match found by", up to the first full stop in
  // plain text (dots inside link addresses don't count), with its links.
  function readIds(line) {
    let text = '';
    let html = '';
    const found = [];
    let done = false;
    const walk = (node) => {
      for (const child of node.childNodes) {
        if (done) return;
        if (child.nodeType === Node.TEXT_NODE) {
          const t = child.textContent.replace(/\u00a0/g, ' ');
          const dot = t.indexOf('.');
          const part = dot >= 0 ? t.slice(0, dot + 1) : t;
          text += part;
          html += escapeHtml(part);
          if (dot >= 0) done = true;
        } else if (child.nodeName === 'A') {
          const t = clean(child.textContent);
          const href = child.getAttribute('href') || '';
          found.push({ text: t, href });
          text += t;
          html += `<a href="${escapeHtml(href)}" target="_blank">${escapeHtml(t)}</a>`;
        } else if (child.nodeType === Node.ELEMENT_NODE) {
          walk(child);
        }
      }
    };
    walk(line);
    return { identifiers: clean(text), identifiersHtml: html.trim(), links: found };
  }
  // The profile's address, from the Profile Link box (div#profile_link:nth-of-type(3)).
  function readProfileUrl(d) {
    const box = d.querySelector('div#profile_link:nth-of-type(3)') || d.querySelector('#profile_link');
    if (!box) return '';
    const a = box.querySelector('a[href^="http"]');
    if (a) return a.getAttribute('href').trim();
    const input = box.querySelector('input');
    if (input && /^https?:\/\//i.test(input.value.trim())) return input.value.trim();
    const m = clean(box.textContent).match(/https?:\/\/\S+/i);
    return m ? m[0] : '';
  }
  // A whole line as text plus its links, e.g. a site name linked to its page.
  function lineHtml(line, keepBreaks = false) {
    let html = '';
    const walk = (node) => {
      for (const child of node.childNodes) {
        if (child.nodeName === 'BR') html += keepBreaks ? '\n' : ' ';
        else if (child.nodeType === Node.TEXT_NODE) html += escapeHtml(child.textContent.replace(/[\s\u00a0]+/g, ' '));
        else if (child.nodeName === 'A') html += `<a href="${escapeHtml(child.getAttribute('href') || '')}" target="_blank">${escapeHtml(clean(child.textContent))}</a>`;
        else if (child.nodeType === Node.ELEMENT_NODE) walk(child);
      }
    };
    walk(line);
    return keepBreaks ? html : html.replace(/\s+/g, ' ').trim();
  }

  function clean(s) { return String(s || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim(); }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }
}

// Reads the Relatives and Associates box on the case's Profile Information page
// (…/webform/{Case_Number}/profile_information).
//
// div#relatives:nth-of-type(4) > p              -> how many were found
// div#relatives:nth-of-type(4) > ul > li:nth-of-type(n)
//                                                -> one person: name, how they are
//                                                   connected, and a profile link
// Returns null when the box is not on the page (yet).
function scanRelatives(doc = document) {
  const box = doc.querySelector('div#relatives:nth-of-type(4)') || doc.querySelector('div#relatives');
  if (!box) return null;
  const clean = (s) => String(s || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  const isUrl = (s) => /^(https?:\/\/|www\.)\S+$/i.test(s);

  const countText = clean(box.querySelector(':scope > p')?.textContent);
  const num = countText.match(/\d+/);
  let count = num ? +num[0] : /\bno\b|\bnone\b|\bnot\b/i.test(countText) ? 0 : null;

  const list = [...box.querySelectorAll(':scope > ul > li')].map((li) => {
    const a = [...li.querySelectorAll('a[href]')].find((x) => /^https?:\/\//i.test(x.getAttribute('href').trim()));
    const url = a ? a.getAttribute('href').trim() : (clean(li.textContent).match(/https?:\/\/\S+/i) || [''])[0];
    const linkText = a ? clean(a.textContent) : '';
    const noise = (t) => isUrl(t) || /^(view\s+)?(profile|profile link|link|open|visit|see profile)$/i.test(t) ||
      /^(connection|connected as|relationship|relation|name|profile link|url)$/i.test(t);

    // Every piece of text on the line, each text node on its own, split at separators.
    const segs = [];
    const walker = doc.createTreeWalker(li, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      clean(n.textContent).replace(/(https?:\/\/|www\.)\S+/gi, ' ').split(/\s*(?:\||[-–—]\s|:\s*|\(|\)|,|•)\s*/).map(clean).forEach((t) => {
        if (t && !noise(t)) segs.push(t);
      });
    }

    // Name: a bold, heading or "name" part, else the link's words (when they aren't
    // an address or "View profile"), else the first piece of the line.
    const strong = li.querySelector('strong, b, h1, h2, h3, h4, h5, h6, .name, [class*="name"]');
    let name = strong ? clean(strong.textContent).replace(/:$/, '') : '';
    if (name && noise(name)) name = '';
    if (!name && linkText && !noise(linkText)) name = linkText;
    if (!name) name = segs[0] || '';
    // How they are connected: what is left, e.g. "Mother", "Associate".
    const connection = clean(segs.filter((t) => t !== name && !name.includes(t)).join(' '));

    const kind = /associate|friend|co-?worker|colleague|neighbou?r|room-?mate|business|employe[re]/i.test(connection) &&
      !/\b(mother|father|son|daughter|brother|sister|wife|husband|spouse|parent|child|aunt|uncle|cousin|niece|nephew|grand|in-law|relative)\b/i.test(connection)
      ? 'associate' : 'relative';
    return { name, connection, url, kind };
  }).filter((r) => r.name || r.url);

  if (count === null) count = list.length;
  return { count, countText, list };
}
