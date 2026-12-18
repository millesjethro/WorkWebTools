// url-export.js
// Bulk Mode: "Copy list" copies the collected URLs one per line, and "Export Excel"
// saves them as an .xlsx file (No., URL, File name). Shared by batch.html and highlights-bulk.html.
(() => {
  "use strict";
  const controls = document.querySelector(".source-controls");
  if (!controls) return;

  const wrap = document.createElement("div");
  wrap.className = "url-export";
  wrap.innerHTML = `
    <button type="button" class="btn btn--blue btn--sm" id="copyUrlsBtn" title="Copy the URLs, one per line">Copy list</button>
    <button type="button" class="btn btn--blue btn--sm" id="exportUrlsBtn" title="Save the URLs as an Excel file">Export Excel</button>`;
  controls.append(wrap);

  // the rows on the page, in row order; empty rows are left out
  function collected() {
    return Array.from(document.querySelectorAll("#rows .row")).map((row) => {
      const name = row.querySelector(".name-input");
      return { url: (row.querySelector(".url-input")?.value || "").trim(), name: (name?.value || (/^\(/.test(name?.placeholder || "") ? "" : name?.placeholder) || "").trim() };
    }).filter((r) => r.url);
  }

  function say(message, kind) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.className = "toast toast--show" + (kind ? ` toast--${kind}` : "");
    toast.hidden = false;
    clearTimeout(say.t);
    say.t = setTimeout(() => { toast.classList.remove("toast--show"); setTimeout(() => { toast.hidden = true; }, 220); }, 2600);
  }

  document.getElementById("copyUrlsBtn").addEventListener("click", async () => {
    const rows = collected();
    if (!rows.length) return say("No URLs to copy yet.", "error");
    const text = rows.map((r) => r.url).join("\n");
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = Object.assign(document.createElement("textarea"), { value: text });
      document.body.append(area); area.select(); document.execCommand("copy"); area.remove();
    }
    say(`Copied ${rows.length} URL${rows.length === 1 ? "" : "s"}.`);
  });

  document.getElementById("exportUrlsBtn").addEventListener("click", () => {
    const rows = collected();
    if (!rows.length) return say("No URLs to export yet.", "error");
    const blob = xlsx([["No.", "URL", "File name"], ...rows.map((r, i) => [i + 1, r.url, r.name])]);
    const stamp = new Date().toISOString().slice(0, 16).replace("T", "_").replace(":", "-");
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `social-capture-urls_${stamp}.xlsx` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    say(`Exported ${rows.length} URL${rows.length === 1 ? "" : "s"}.`);
  });

  // ---------- a small .xlsx writer: one sheet, text and number cells, URLs as links ----------
  const xml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
  const col = (i) => String.fromCharCode(65 + i);
  function xlsx(table) {
    const links = [];
    const sheetRows = table.map((cells, r) => `<row r="${r + 1}">` + cells.map((v, c) => {
      const ref = col(c) + (r + 1), style = r === 0 ? ' s="1"' : "";
      if (typeof v === "number") return `<c r="${ref}"${style}><v>${v}</v></c>`;
      if (r > 0 && c === 1 && /^https?:\/\//i.test(v) && v.length < 2080) links.push([ref, v]);
      return `<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
    }).join("") + "</row>").join("");
    const files = {
      "[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
      "_rels/.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      "xl/workbook.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="URLs" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      "xl/_rels/workbook.xml.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
      "xl/styles.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
      "xl/worksheets/sheet1.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="6" customWidth="1"/><col min="2" max="2" width="70" customWidth="1"/><col min="3" max="3" width="40" customWidth="1"/></cols><sheetData>${sheetRows}</sheetData>${links.length ? `<hyperlinks>${links.map(([ref], i) => `<hyperlink ref="${ref}" r:id="rL${i + 1}"/>`).join("")}</hyperlinks>` : ""}</worksheet>`,
    };
    if (links.length) files["xl/worksheets/_rels/sheet1.xml.rels"] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${links.map(([, url], i) => `<Relationship Id="rL${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${xml(url)}" TargetMode="External"/>`).join("")}</Relationships>`;
    return new Blob([zip(files)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }

  // stored (uncompressed) zip
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (b) => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) {
    const enc = new TextEncoder(), parts = [], central = [];
    let offset = 0;
    for (const [name, text] of Object.entries(files)) {
      const nameB = enc.encode(name), data = enc.encode(text), crc = crc32(data);
      const head = new DataView(new ArrayBuffer(30));
      head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true); head.setUint16(6, 0x0800, true);
      head.setUint32(14, crc, true); head.setUint32(18, data.length, true); head.setUint32(22, data.length, true); head.setUint16(26, nameB.length, true);
      const dir = new DataView(new ArrayBuffer(46));
      dir.setUint32(0, 0x02014b50, true); dir.setUint16(4, 20, true); dir.setUint16(6, 20, true); dir.setUint16(8, 0x0800, true);
      dir.setUint32(16, crc, true); dir.setUint32(20, data.length, true); dir.setUint32(24, data.length, true); dir.setUint16(28, nameB.length, true); dir.setUint32(42, offset, true);
      parts.push(new Uint8Array(head.buffer), nameB, data);
      central.push(new Uint8Array(dir.buffer), nameB);
      offset += 30 + nameB.length + data.length;
    }
    const size = central.reduce((t, p) => t + p.length, 0), end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, central.length / 2, true); end.setUint16(10, central.length / 2, true);
    end.setUint32(12, size, true); end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, new Uint8Array(end.buffer)]);
  }
  // for a test page
  window.__socialCaptureXlsx = xlsx;
})();
