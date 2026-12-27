/* audio/audio-utils.js — Audio buffer utilities, WAV/MP3 encoding, zip store and file saving */

function wavBlob(b) {
  const ch = b.numberOfChannels,
    n = b.length,
    buf = new ArrayBuffer(44 + n * ch * 2),
    v = new DataView(buf),
    w = (o, t) => [...t].forEach((x, i) => v.setUint8(o + i, x.charCodeAt(0)));
  w(0, 'RIFF');
  v.setUint32(4, 36 + n * ch * 2, true);
  w(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, ch, true);
  v.setUint32(24, b.sampleRate, true);
  v.setUint32(28, b.sampleRate * ch * 2, true);
  v.setUint16(32, ch * 2, true);
  v.setUint16(34, 16, true);
  w(36, 'data');
  v.setUint32(40, n * ch * 2, true);
  const d = [...Array(ch)].map((_, i) => b.getChannelData(i));
  let o = 44;
  for (let i = 0; i < n; i++)
    for (let k = 0; k < ch; k++) {
      const x = Math.max(-1, Math.min(1, d[k][i]));
      v.setInt16(o, x < 0 ? x * 32768 : x * 32767, true);
      o += 2;
    }
  return new Blob([buf], {type: 'audio/wav'});
}
function cutBuf(b, a, e) {
  const s0 = Math.floor(a * b.sampleRate),
    n = Math.max(1, Math.floor(e * b.sampleRate) - s0),
    o = ac.createBuffer(b.numberOfChannels, n, b.sampleRate);
  for (let k = 0; k < b.numberOfChannels; k++)
    o.getChannelData(k).set(b.getChannelData(k).subarray(s0, s0 + n));
  return o;
}
function normBuf(b) {
  let pk = 0;
  for (let k = 0; k < b.numberOfChannels; k++) {
    const d = b.getChannelData(k);
    for (let i = 0; i < d.length; i++) {
      const v = Math.abs(d[i]);
      if (v > pk) pk = v;
    }
  }
  const g = pk ? 0.98 / pk : 1,
    o = ac.createBuffer(b.numberOfChannels, b.length, b.sampleRate);
  for (let k = 0; k < b.numberOfChannels; k++) {
    const s0 = b.getChannelData(k),
      t = o.getChannelData(k);
    for (let i = 0; i < s0.length; i++) t[i] = s0[i] * g;
  }
  return o;
}
function crc32(u) {
  let c,
    t =
      crc32.t ||
      (crc32.t = [...Array(256)].map((_, n) => {
        c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        return c >>> 0;
      }));
  let r = -1;
  for (let i = 0; i < u.length; i++) r = t[(r ^ u[i]) & 255] ^ (r >>> 8);
  return (r ^ -1) >>> 0;
}
function zipStore(name, u) {
  const nb = new TextEncoder().encode(name),
    crc = crc32(u),
    n = u.length,
    hd = new DataView(new ArrayBuffer(30 + nb.length)),
    cd = new DataView(new ArrayBuffer(46 + nb.length)),
    eo = new DataView(new ArrayBuffer(22));
  hd.setUint32(0, 0x04034b50, true);
  hd.setUint16(4, 20, true);
  hd.setUint16(6, 0x0800, true);
  hd.setUint16(12, 0x21, true);
  hd.setUint32(14, crc, true);
  hd.setUint32(18, n, true);
  hd.setUint32(22, n, true);
  hd.setUint16(26, nb.length, true);
  new Uint8Array(hd.buffer).set(nb, 30);
  cd.setUint32(0, 0x02014b50, true);
  cd.setUint16(4, 20, true);
  cd.setUint16(6, 20, true);
  cd.setUint16(8, 0x0800, true);
  cd.setUint16(14, 0x21, true);
  cd.setUint32(16, crc, true);
  cd.setUint32(20, n, true);
  cd.setUint32(24, n, true);
  cd.setUint16(28, nb.length, true);
  new Uint8Array(cd.buffer).set(nb, 46);
  eo.setUint32(0, 0x06054b50, true);
  eo.setUint16(8, 1, true);
  eo.setUint16(10, 1, true);
  eo.setUint32(12, 46 + nb.length, true);
  eo.setUint32(16, 30 + nb.length + n, true);
  return new Blob([hd, u, cd, eo], {type: 'application/zip'});
}
async function saveFile(name, blob, note) {
  if (window.top !== window && window.claude && window.claude.use) {
    let dl = null;
    try {
      dl = await window.claude.use('downloads');
    } catch (e) {}
    if (dl) {
      try {
        await dl.save({filename: name, data: blob});
        note('Saved ' + name);
        return;
      } catch (e) {
        const code = e && e.code;
        if (code == 'declined') {
          note('Save cancelled');
          return;
        }
        if (code == 'rejected_extension') {
          try {
            await dl.save({
              filename: name.replace(/\.[^.]+$/, '') + '.zip',
              data: zipStore(name, new Uint8Array(await blob.arrayBuffer()))
            });
            note(
              'This view only saves certain file types — saved as ' + name.replace(/\.[^.]+$/, '') + '.zip'
            );
            return;
          } catch (e2) {
            note('Could not save here (' + ((e2 && e2.code) || 'error') + ')');
            return;
          }
        }
        note('Could not save here (' + (code || 'error') + ')');
        return;
      }
    }
  }
  const u = URL.createObjectURL(blob),
    a = h('a', {href: u, download: name});
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 120000);
  note('Exported ' + name);
}
const LAME = 'https://cdnjs.cloudflare.com/ajax/libs/lamejs/1.2.1/lame.min.js';
function loadLame() {
  return window.lamejs
    ? Promise.resolve()
    : new Promise((res, rej) => {
        const t = document.createElement('script');
        t.src = LAME;
        t.onload = res;
        t.onerror = () => rej(new Error('lamejs failed to load'));
        document.head.append(t);
      });
}
async function mp3Blob(b, kbps, onP) {
  onP && onP(-1, 'Loading encoder…');
  await loadLame();
  const ch = Math.min(2, b.numberOfChannels),
    enc = new lamejs.Mp3Encoder(ch, b.sampleRate, kbps),
    L = b.getChannelData(0),
    Rr = ch > 1 ? b.getChannelData(1) : null,
    out = [],
    n = b.length,
    blk = 1152 * 40;
  const i16 = a => {
    const o = new Int16Array(a.length);
    for (let i = 0; i < a.length; i++) {
      const x = Math.max(-1, Math.min(1, a[i]));
      o[i] = x < 0 ? x * 32768 : x * 32767;
    }
    return o;
  };
  for (let i = 0; i < n; i += blk) {
    const l = i16(L.subarray(i, i + blk)),
      d = Rr ? enc.encodeBuffer(l, i16(Rr.subarray(i, i + blk))) : enc.encodeBuffer(l);
    if (d.length) out.push(new Int8Array(d));
    onP && onP(Math.min(1, (i + blk) / n), 'Encoding MP3…');
    await new Promise(r => setTimeout(r));
  }
  const f = enc.flush();
  if (f.length) out.push(new Int8Array(f));
  return new Blob(out, {type: 'audio/mpeg'});
}
