import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const name = readdirSync('/input')[0];
const buf = readFileSync('/input/' + name);
const n = buf.length;

// Open-addressing hash table over word spans in the buffer: a word is
// stored as (offset, length) and only decoded if it reaches the top 10.
// Collisions are settled by comparing the actual bytes, never by hash
// alone, so hash-colliding words stay distinct.
let cap = 1 << 15;
while (cap < n >> 4) cap <<= 1;
let mask = cap - 1;
let distinct = 0;
let offs = new Int32Array(cap).fill(-1);
let lens = new Int32Array(cap);
let counts = new Int32Array(cap);
let hashes = new Int32Array(cap);

function grow() {
  const oldOffs = offs, oldLens = lens, oldCounts = counts, oldHashes = hashes;
  cap <<= 1;
  mask = cap - 1;
  offs = new Int32Array(cap).fill(-1);
  lens = new Int32Array(cap);
  counts = new Int32Array(cap);
  hashes = new Int32Array(cap);
  for (let i = 0; i < oldOffs.length; i++) {
    const o = oldOffs[i];
    if (o < 0) continue;
    let idx = oldHashes[i] & mask;
    while (offs[idx] >= 0) idx = (idx + 1) & mask;
    offs[idx] = o;
    lens[idx] = oldLens[i];
    counts[idx] = oldCounts[i];
    hashes[idx] = oldHashes[i];
  }
}

function addWord(start, len, h) {
  h = (h ^ (h >>> 13)) | 0;
  let idx = h & mask;
  for (;;) {
    const o = offs[idx];
    if (o < 0) {
      offs[idx] = start;
      lens[idx] = len;
      counts[idx] = 1;
      hashes[idx] = h;
      if (++distinct * 2 > cap) grow();
      return;
    }
    if (hashes[idx] === h && lens[idx] === len) {
      let same = true;
      for (let j = 0; j < len; j++) {
        if (buf[o + j] !== buf[start + j]) { same = false; break; }
      }
      if (same) {
        counts[idx]++;
        return;
      }
    }
    idx = (idx + 1) & mask;
  }
}

let start = -1;
let h = 0;
for (let i = 0; i <= n; i++) {
  const b = i < n ? buf[i] : 32;
  if (b >= 97 && b <= 122) {
    if (start < 0) {
      start = i;
      h = b;
    } else {
      h = (Math.imul(h, 31) + b) | 0;
    }
  } else if (start >= 0) {
    addWord(start, i - start, h);
    start = -1;
  }
}

// Byte-order comparison of two word spans (a prefix word comes first).
function cmpSpan(o1, l1, o2, l2) {
  const m = l1 < l2 ? l1 : l2;
  for (let j = 0; j < m; j++) {
    const d = buf[o1 + j] - buf[o2 + j];
    if (d !== 0) return d;
  }
  return l1 - l2;
}

const top = []; // [count, offset, length], best first, at most 10
for (let idx = 0; idx < cap; idx++) {
  const o = offs[idx];
  if (o < 0) continue;
  const c = counts[idx];
  const len = lens[idx];
  if (top.length === 10) {
    const last = top[9];
    if (c < last[0]) continue;
    if (c === last[0] && cmpSpan(o, len, last[1], last[2]) > 0) continue;
  }
  let pos = 0;
  while (pos < top.length) {
    const t = top[pos];
    if (t[0] > c) { pos++; continue; }
    if (t[0] === c && cmpSpan(t[1], t[2], o, len) < 0) { pos++; continue; }
    break;
  }
  top.splice(pos, 0, [c, o, len]);
  if (top.length > 10) top.pop();
}

let out = '';
for (const [c, o, len] of top) {
  out += buf.toString('latin1', o, o + len) + ' ' + c + '\n';
}
writeFileSync('/output/' + name.slice(0, -2) + 'out', out);
