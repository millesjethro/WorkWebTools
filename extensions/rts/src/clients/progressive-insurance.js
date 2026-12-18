// RTS client: Progressive Insurance
//
// RULES (when "Progressive Insurance" is picked in the popup's Client box; RTS then runs only these rules plus the
// screenshot stats and screenshot table checks, and warns if the report's subheader names another client)
//  Report Summaries
//   1. Report Highlights must not use "Relative", "Relatives", "Subject" or "Subject's".
//  Networks
//   2. Every network's Profile Summary (Google and Category 17 included) must not use "Relative", "Relatives",
//      "Subject" or "Subject's".
//   3. "Identified Account" must not appear anywhere on the page.
//   4. Except on Google: after "Identified Business Page:" or any "Identified [word] Page:", the next word or phrase must
//      be a hyperlink to the profile link. Unlinked text, a link to another URL, or nothing after the label is marked red.
//
// Each client file registers itself in RTS_CLIENTS. content.js calls the hooks of the client picked in the popup with `rts`, the toolkit content.js passes in (paint, wrapText, rangeChecks, bodiesOf, ...).
(globalThis.RTS_CLIENTS = globalThis.RTS_CLIENTS || {}).progressive_insurance = (() => {
  const NAME = 'Progressive Insurance';
  const COLOR = 'red';
  const WORDS = /\b(?:relatives?|subject(?:['’]s)?)\b/gi;
  const PAGE_LABEL = /\bidentified\s+[\p{L}\p{N}][\p{L}\p{N}&'’-]*\s+page\s*:/giu;
  let linkKeys = null;              // profile link url keys for this run (null on Google)

  const words = (rts, body) => rts.wrapText(body, WORDS, m => ({
    color: COLOR, label: `${NAME}: “${m[0]}” is not allowed in the summary`,
    detail: 'Do not use Relative, Relatives, Subject or Subject’s',
  }));

  // Rule 4
  function pageLabels(rts, body) {
    rts.rangeChecks(body, (full, parts) => {
      const items = [];
      const nodeAt = pos => parts.find(({ n, start }) => pos >= start && pos < start + n.nodeValue.length)?.n;
      for (const m of full.matchAll(PAGE_LABEL)) {
        const labelEnd = m.index + m[0].length;
        const next = full.slice(labelEnd).search(/[^\s ]/);
        const label = m[0].replace(/\s+/g, ' ');
        if (next < 0) {
          items.push({ s: m.index, e: labelEnd, res: { color: COLOR,
            label: `${NAME}: nothing follows “${label}”`, detail: 'Add the page name, hyperlinked to the profile link' } });
          continue;
        }
        const start = labelEnd + next;
        const link = nodeAt(start)?.parentElement.closest('a[href]');
        if (!link || !link.getAttribute('href').trim()) {
          const phrase = full.slice(start).match(/^[^\n.,;:]{1,60}/)?.[0].trimEnd() || full.slice(start, start + 1);
          items.push({ s: start, e: start + phrase.length, res: { color: COLOR,
            label: `${NAME}: the name after “${label}” must be hyperlinked to the profile link`, detail: phrase } });
          continue;
        }
        if (linkKeys.size && !linkKeys.has(rts.hrefKey(link))) {   // paint only adds a class: safe while the text is read
          rts.paint(link, COLOR, `${NAME}: the link after “${label}” is not the profile link`, (link.getAttribute('href') || '').slice(0, 80));
          continue;
        }
      }
      return items;
    });
  }

  return {
    names: [NAME],
    check: 'progressive',                                 // can be switched off per mode with checks: { progressive: false }

    // Rule 1
    reportSummaries(rts) {
      rts.byId('report_highlights', 'Report highlights', el => rts.bodiesOf(el).forEach(body => words(rts, body)));
    },
    // Rule 2, and the profile link for rule 4
    network(rts, { google, summaries }) {
      linkKeys = google ? null : rts.profileLinkKeys();
      summaries.forEach(el => {
        rts.where('Profile summary');
        rts.bodiesOf(el).forEach(body => words(rts, body));
      });
    },
    // Rule 4, per summary (not on "No match found."), before other checks wrap the text
    networkSummary(rts, body) {
      if (linkKeys) pageLabels(rts, body);
    },
    // Rule 3
    networkAfter(rts) {
      rts.summaryCheckRoots().forEach(root => {
        rts.where(rts.sectionName(root));
        rts.rangeChecks(root, full => [...full.matchAll(/\bidentified\s+account\b/gi)].map(m => ({
          s: m.index, e: m.index + m[0].length,
          res: { color: COLOR, label: `${NAME}: “Identified Account” is not allowed`, detail: m[0] },
        })));
      });
    },
  };
})();
