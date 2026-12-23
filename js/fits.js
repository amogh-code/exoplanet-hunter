// Reads the light curve table out of a NASA FITS file (Kepler, K2, TESS). No library.
const SIZE = { L: 1, B: 1, I: 2, J: 4, K: 8, E: 4, D: 8, A: 1 };

function header(bytes, at) {
  const h = {}; let end = false;
  const td = new TextDecoder('latin1');
  while (!end) {
    if (at + 2880 > bytes.length) throw new Error('This file ends too early to be a light curve.');
    const block = td.decode(bytes.subarray(at, at + 2880)); at += 2880;
    for (let i = 0; i < 2880; i += 80) {
      const card = block.slice(i, i + 80), key = card.slice(0, 8).trim();
      if (key === 'END') { end = true; break; }
      if (card[8] !== '=') continue;
      let v = card.slice(10);
      const q = v.match(/^\s*'((?:[^']|'')*)'/);
      if (q) v = q[1].trim();
      else { v = v.split('/')[0].trim(); if (v === 'T') v = true; else if (v === 'F') v = false; else v = v === '' ? null : Number(v); }
      if (!(key in h)) h[key] = v;
    }
  }
  return [h, at];
}

export function readFits(buffer, want) {
  const bytes = new Uint8Array(buffer), view = new DataView(buffer);
  if (new TextDecoder('latin1').decode(bytes.subarray(0, 6)) !== 'SIMPLE') throw new Error('This is not a FITS file.');
  let [primary, at] = header(bytes, 0);
  while (at < bytes.length) {
    const [h, data] = header(bytes, at);
    let size = Math.abs(h.BITPIX) / 8 * (h.PCOUNT || 0);
    let n = Math.abs(h.BITPIX) / 8; for (let i = 1; i <= h.NAXIS; i++) n *= h['NAXIS' + i];
    size += h.NAXIS ? n : 0;
    if (h.XTENSION === 'BINTABLE') {
      const rows = h.NAXIS2, width = h.NAXIS1, cols = {}; let offset = 0;
      for (let c = 1; c <= h.TFIELDS; c++) {
        const [, rep, type] = String(h['TFORM' + c]).match(/^(\d*)([A-Z])/), name = h['TTYPE' + c];
        cols[name] = { offset, type, rep: rep === '' ? 1 : +rep };
        offset += SIZE[type] * cols[name].rep;
      }
      if (cols.TIME) {
        const out = {};
        for (const name of want) {
          const c = cols[name]; if (!c || c.rep !== 1) continue;
          const a = c.type === 'E' ? new Float32Array(rows) : c.type === 'J' ? new Int32Array(rows) : new Float64Array(rows);
          for (let r = 0, p = data + c.offset; r < rows; r++, p += width)
            a[r] = c.type === 'D' ? view.getFloat64(p) : c.type === 'E' ? view.getFloat32(p) : c.type === 'J' ? view.getInt32(p) : view.getInt16(p);
          out[name] = a;
        }
        return { primary, table: h, rows, cols: out };
      }
    }
    at = data + Math.ceil(size / 2880) * 2880;
  }
  throw new Error('No light curve table in this file.');
}
