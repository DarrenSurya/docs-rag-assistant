/**
 * Splits markdown documents into retrieval chunks.
 * Strategy: one chunk per "## section" (keeps a FAQ answer together); sections longer than
 * maxWords are split on word boundaries with a small overlap so no sentence is cut off from its context.
 */
export function chunkMarkdown(source, markdown, { maxWords = 120, overlap = 20 } = {}) {
  const chunks = [];
  const docTitle = /^#\s+(.+)$/m.exec(markdown)?.[1]?.trim() ?? source;
  const sections = markdown.split(/^##\s+/m);
  // sections[0] is whatever precedes the first "##" (usually the "# Title" line)
  const parts = sections.map((s, i) => {
    if (i === 0) return { heading: docTitle, body: s.replace(/^#\s+.+$/m, '').trim() };
    const nl = s.indexOf('\n');
    return { heading: s.slice(0, nl === -1 ? s.length : nl).trim(), body: nl === -1 ? '' : s.slice(nl + 1).trim() };
  });

  for (const { heading, body } of parts) {
    if (!body) continue;
    const words = body.split(/\s+/);
    if (words.length <= maxWords) {
      chunks.push(makeChunk(source, docTitle, heading, body, chunks.length));
      continue;
    }
    for (let start = 0; start < words.length; start += maxWords - overlap) {
      const slice = words.slice(start, start + maxWords).join(' ');
      chunks.push(makeChunk(source, docTitle, heading, slice, chunks.length));
      if (start + maxWords >= words.length) break;
    }
  }
  return chunks;
}

function makeChunk(source, docTitle, heading, text, index) {
  return { id: `${source}#${index}`, source, title: docTitle, heading, text };
}
