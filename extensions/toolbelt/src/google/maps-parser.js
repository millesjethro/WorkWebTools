function parseMapsReviewDates(body) {
  // Accept Google's anti-XSSI prefix, including whitespace/newlines.
  const data = JSON.parse(body.replace(/^\s*\)\s*\]\s*\}\s*'\s*/, ''));
  const results = [];
  const isTimestamp = value => Number.isSafeInteger(value)
    && value >= 946684800000000 && value < 4102444800000000;

  function walk(node) {
    if (!Array.isArray(node)) return;
    const meta = node[1], author = meta?.[4]?.[5];
    if (typeof node[0] === 'string' && Array.isArray(meta) && isTimestamp(meta[2])
      && typeof author?.[0] === 'string' && typeof author?.[3] === 'string' && Array.isArray(node[2]?.[0])) {
      const [createdAt, updatedAt] = meta.slice(2, 4);
      const responseAt = node[3]?.[1];
      results.push({
        id: node[0],
        author: author[0],
        contributor: author[3],
        timestamp: createdAt,
        editedAt: isTimestamp(updatedAt) && updatedAt > createdAt ? updatedAt : undefined,
        responseAt: isTimestamp(responseAt) ? responseAt : undefined,
        relative: meta[6],
        text: node[2]?.[15]?.[0]?.[0] || '',
      });
      return;
    }
    node.forEach(walk);
  }
  walk(data);
  return results;
}
if (typeof module !== 'undefined') module.exports = parseMapsReviewDates;
