/** Reads certificates, certificate requests and public keys (PEM) without any network or library. */

const MAX_BLOCKS = 20, MAX_NODES = 20000, MAX_DEPTH = 30, MAX_TEXT = 500_000;

export interface PemItem { title: string; rows: [string, string][]; notes: string[]; der?: Uint8Array }

interface Der { tag: number; start: number; body: number; end: number; kids: Der[] }

function readDer(b: Uint8Array): Der {
  let count = 0;
  const read = (at: number, limit: number, depth: number): Der => {
    if (++count > MAX_NODES || depth > MAX_DEPTH) throw new Error('The data is nested too deeply or too large.');
    if (at + 2 > limit) throw new Error('The data ends too early.');
    const tag = b[at];
    if ((tag & 31) === 31) throw new Error('The data has an unknown form.');
    let len = b[at + 1], body = at + 2;
    if (len === 128) throw new Error('The data has an unknown form.');
    if (len > 128) {
      const n = len & 127;
      if (n > 4 || body + n > limit) throw new Error('The data has a wrong length.');
      len = 0;
      for (let i = 0; i < n; i++) len = len * 256 + b[body + i];
      body += n;
    }
    const end = body + len;
    if (end > limit) throw new Error('The data ends too early.');
    const kids: Der[] = [];
    if (tag & 32) for (let p = body; p < end;) { const k = read(p, end, depth + 1); kids.push(k); p = k.end; }
    return { tag, start: at, body, end, kids };
  };
  const root = read(0, b.length, 0);
  if (root.end !== b.length) throw new Error('There is more data after the end.');
  return root;
}

const OIDS: Record<string, string> = {
  '2.5.4.3': 'CN', '2.5.4.4': 'SN', '2.5.4.5': 'serialNumber', '2.5.4.6': 'C', '2.5.4.7': 'L', '2.5.4.8': 'ST', '2.5.4.9': 'street', '2.5.4.10': 'O', '2.5.4.11': 'OU', '2.5.4.12': 'title', '2.5.4.42': 'GN', '2.5.4.97': 'organizationIdentifier',
  '1.2.840.113549.1.9.1': 'emailAddress', '0.9.2342.19200300.100.1.25': 'DC', '0.9.2342.19200300.100.1.1': 'UID',
  '1.2.840.113549.1.1.1': 'RSA', '1.2.840.113549.1.1.10': 'RSA-PSS', '1.2.840.10040.4.1': 'DSA', '1.2.840.10045.2.1': 'EC', '1.3.101.110': 'X25519', '1.3.101.111': 'X448', '1.3.101.112': 'Ed25519', '1.3.101.113': 'Ed448',
  '1.2.840.113549.1.1.4': 'RSA with MD5', '1.2.840.113549.1.1.5': 'RSA with SHA-1', '1.2.840.113549.1.1.11': 'RSA with SHA-256', '1.2.840.113549.1.1.12': 'RSA with SHA-384', '1.2.840.113549.1.1.13': 'RSA with SHA-512',
  '1.2.840.10045.4.1': 'ECDSA with SHA-1', '1.2.840.10045.4.3.2': 'ECDSA with SHA-256', '1.2.840.10045.4.3.3': 'ECDSA with SHA-384', '1.2.840.10045.4.3.4': 'ECDSA with SHA-512',
  '1.2.840.10045.3.1.7': 'P-256 (prime256v1)', '1.3.132.0.34': 'P-384 (secp384r1)', '1.3.132.0.35': 'P-521 (secp521r1)', '1.3.132.0.10': 'secp256k1',
  '1.3.6.1.5.5.7.3.1': 'TLS server', '1.3.6.1.5.5.7.3.2': 'TLS client', '1.3.6.1.5.5.7.3.3': 'code signing', '1.3.6.1.5.5.7.3.4': 'email', '1.3.6.1.5.5.7.3.8': 'time stamps', '1.3.6.1.5.5.7.3.9': 'OCSP answers', '2.5.29.37.0': 'any use',
};
const KEY_USAGE = ['digital signature', 'non-repudiation', 'key encipherment', 'data encipherment', 'key agreement', 'sign certificates', 'sign revocation lists', 'encipher only', 'decipher only'];

class Reader {
  constructor(readonly b: Uint8Array) {}
  bytes(n: Der) { return this.b.subarray(n.body, n.end); }
  hex(n: Der) { return [...this.bytes(n)].map(x => x.toString(16).padStart(2, '0')).join(':').toUpperCase(); }
  oid(n?: Der): string {
    if (!n || n.tag !== 6 || n.end === n.body || n.end - n.body > 64) throw new Error('A name of an algorithm or field is broken.');
    const parts: bigint[] = [];
    let v = 0n;
    for (const x of this.bytes(n)) { v = v * 128n + BigInt(x & 127); if (x < 128) { parts.push(v); v = 0n; } }
    const first = parts.shift() ?? 0n, top = first < 40n ? 0n : first < 80n ? 1n : 2n;
    return [top, first - top * 40n, ...parts].join('.');
  }
  name(n?: Der) { const o = this.oid(n); return Object.hasOwn(OIDS, o) ? OIDS[o] : o; }
  text(n: Der) {
    const b = this.bytes(n);
    if (n.tag === 0x1e) { let s = ''; for (let i = 0; i + 1 < b.length; i += 2) s += String.fromCharCode(b[i] * 256 + b[i + 1]); return s; }
    return n.tag === 0x0c ? new TextDecoder().decode(b) : Array.from(b, x => String.fromCharCode(x)).join('');
  }
  /** Characters that would break or fake a line are shown as an escape. */
  clean(s: string) { return s.slice(0, 2000).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`); }
  dn(n: Der) { return n.kids.map(set => set.kids.map(p => `${this.name(p.kids[0])}=${p.kids[1] ? this.clean(this.text(p.kids[1])).replace(/[,+\\]/g, '\\$&') : ''}`).join(' + ')).join(', ') || '(empty)'; }
  date(n?: Der) {
    const m = n && /^(\d{2}|\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)Z$/.exec(this.text(n));
    if (!n || !m || (m[1].length === 2) !== (n.tag === 0x17)) throw new Error('A date is broken.');
    const y = m[1].length === 4 ? +m[1] : +m[1] < 50 ? 2000 + +m[1] : 1900 + +m[1];
    return new Date(Date.UTC(y, +m[2] - 1, +m[3], +m[4], +m[5], +m[6]));
  }
}

const show = (d: Date) => d.toISOString().replace('T', ' ').replace(/:\d\d\.000Z$/, ' UTC');

function ip(b: Uint8Array) {
  if (b.length === 4) return b.join('.');
  if (b.length !== 16) return 'broken address';
  const w = Array.from({ length: 8 }, (_, i) => (b[2 * i] * 256 + b[2 * i + 1]).toString(16));
  let at = -1, len = 1;
  for (let i = 0; i < 8; i++) { let n = 0; while (w[i + n] === '0') n++; if (n > len) { at = i; len = n; } }
  return at < 0 ? w.join(':') : `${w.slice(0, at).join(':')}::${w.slice(at + len).join(':')}`;
}

function publicKey(r: Reader, spki: Der, out: PemItem) {
  const alg = r.name(spki.kids[0]?.kids[0]), bits = spki.kids[1];
  if (!bits || bits.tag !== 3) throw new Error('The public key is broken.');
  if (alg === 'RSA' || alg === 'RSA-PSS') {
    const key = r.b.slice(bits.body + 1, bits.end), n = readDer(key).kids[0];
    if (!n) throw new Error('The public key is broken.');
    let i = n.body;
    while (i < n.end && key[i] === 0) i++;
    const size = i < n.end ? (n.end - i) * 8 - Math.clz32(key[i]) + 24 : 0;
    out.rows.push(['Key', `${alg}, ${size} bits`]);
    if (size < 2048) out.notes.push('This RSA key is too short. 2048 bits are the minimum today.');
  } else out.rows.push(['Key', alg === 'EC' ? `EC, ${spki.kids[0].kids[1]?.tag === 6 ? r.name(spki.kids[0].kids[1]) : 'own curve'}` : alg]);
}

function extensions(r: Reader, list: Der, out: PemItem) {
  const found = { names: false, ca: false };
  for (const e of list.kids) {
    const id = r.oid(e.kids[0]), last = e.kids[e.kids.length - 1];
    if (last.tag !== 4) continue;
    if (!['2.5.29.17', '2.5.29.19', '2.5.29.15', '2.5.29.37'].includes(id)) continue;
    const s = new Reader(r.b.slice(last.body, last.end)), v = readDer(s.b);
    if (id === '2.5.29.17') {
      found.names = true;
      out.rows.push(['Valid for', v.kids.map(k => ({ 0x82: () => `DNS ${s.clean(s.text(k))}`, 0x87: () => `IP ${ip(s.bytes(k))}`, 0x81: () => `email ${s.clean(s.text(k))}`, 0x86: () => `URI ${s.clean(s.text(k))}` } as Record<number, () => string>)[k.tag]?.() ?? 'other name').join(', ')]);
    } else if (id === '2.5.29.19') {
      found.ca = v.kids[0]?.tag === 1 && s.bytes(v.kids[0])[0] !== 0;
      const depth = v.kids.find(k => k.tag === 2);
      out.rows.push(['Is a CA', found.ca ? `yes${depth ? `, with at most ${parseInt(s.hex(depth).replace(/:/g, ''), 16)} further CAs below` : ''}` : 'no']);
    } else if (id === '2.5.29.15') {
      const b = s.bytes(v), uses = KEY_USAGE.filter((_, i) => (b[1 + (i >> 3)] ?? 0) & (128 >> (i & 7)));
      out.rows.push(['Key may', uses.join(', ') || 'nothing']);
    } else out.rows.push(['Use', v.kids.map(k => s.name(k)).join(', ')]);
  }
  return found;
}

function signature(r: Reader, alg: Der, out: PemItem) {
  const n = r.name(alg?.kids[0]);
  out.rows.push(['Signed with', n]);
  if (/MD5|SHA-1$/.test(n)) out.notes.push(`${n.replace(/.* with /, '')} is broken for signatures.`);
}

function certificate(b: Uint8Array, now: number): PemItem {
  const r = new Reader(b), out: PemItem = { title: 'Certificate', rows: [], notes: [], der: b }, root = readDer(b), tbs = root.kids[0];
  const k = tbs?.kids ?? [], i = k[0]?.tag === 0xa0 ? 1 : 0;
  if (root.kids.length !== 3 || k.length < i + 6) throw new Error('This is no certificate.');
  const [serial, , issuer, validity, subject, spki] = k.slice(i), from = r.date(validity.kids[0]), to = r.date(validity.kids[1]);
  const who = r.dn(subject), by = r.dn(issuer);
  out.rows.push(['For', who], ['Signed by', by === who ? `${by} (itself)` : by], ['Valid from', show(from)], ['Valid until', show(to)], ['Serial number', r.hex(serial)]);
  publicKey(r, spki, out);
  signature(r, root.kids[1], out);
  const ext = k.find(x => x.tag === 0xa3), found = ext?.kids[0] ? extensions(r, ext.kids[0], out) : { names: false, ca: false };
  const days = Math.floor((to.getTime() - now) / 86_400_000);
  if (now > to.getTime()) out.notes.push('This certificate has expired.');
  else if (now < from.getTime()) out.notes.push('This certificate is not valid yet.');
  else out.notes.push(`It expires in ${days} ${days === 1 ? 'day' : 'days'}.`);
  if (!found.names && !found.ca) out.notes.push('It has no list of host names (subjectAltName). Browsers do not accept it for a website: they ignore the name in `CN`.');
  return out;
}

function request(b: Uint8Array): PemItem {
  const r = new Reader(b), out: PemItem = { title: 'Certificate request (CSR)', rows: [], notes: [], der: b }, root = readDer(b), k = root.kids[0]?.kids ?? [];
  if (root.kids.length !== 3 || k.length < 3) throw new Error('This is no certificate request.');
  out.rows.push(['For', r.dn(k[1])]);
  publicKey(r, k[2], out);
  signature(r, root.kids[1], out);
  const want = k[3]?.kids.find(a => r.oid(a.kids[0]) === '1.2.840.113549.1.9.14')?.kids[1]?.kids[0];
  if (!(want && extensions(r, want, out).names)) out.notes.push('It asks for no host names (subjectAltName).');
  return out;
}

/** Private keys are named, never read. */
export function readPem(text: string, now = Date.now()): PemItem[] {
  if (text.length > MAX_TEXT) throw new Error('The text is too long.');
  const out: PemItem[] = [], begin = /-----BEGIN ([A-Z0-9 ]{1,40})-----/g;
  for (let m = begin.exec(text); m; m = begin.exec(text)) {
    if (out.length === MAX_BLOCKS) throw new Error(`Only ${MAX_BLOCKS} blocks can be read at once.`);
    const kind = m[1], end = text.indexOf(`-----END ${kind}-----`, begin.lastIndex);
    if (/PRIVATE KEY$/.test(kind)) {
      out.push({ title: 'Private key', rows: [['Kind', /ENCRYPTED/.test(kind) || end > 0 && /^\s*Proc-Type: 4,ENCRYPTED/.test(text.slice(begin.lastIndex, begin.lastIndex + 60)) ? 'protected with a password' : 'not protected with a password']], notes: ['CMDUS does not read private keys. Never paste one into a website, a chat or a ticket. If others could have seen it, create a new key and replace the certificate.'] });
      if (end > 0) begin.lastIndex = end;
      continue;
    }
    if (end < 0) throw new Error(`The line \`-----END ${kind}-----\` is missing.`);
    const body = text.slice(begin.lastIndex, end).replace(/\s+/g, '');
    begin.lastIndex = end;
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(body) || body.length % 4) throw new Error(`The Base64 text of ${kind} is broken. Was a part not copied?`);
    const b = Uint8Array.from(atob(body), c => c.charCodeAt(0));
    if (/^(?:X509 |TRUSTED )?CERTIFICATE$/.test(kind)) {
      // TRUSTED CERTIFICATE has settings of OpenSSL behind the certificate.
      out.push(certificate(kind.startsWith('TRUSTED') ? b.slice(0, trustedEnd(b)) : b, now));
    } else if (/^(?:NEW )?CERTIFICATE REQUEST$/.test(kind)) out.push(request(b));
    else if (kind === 'PUBLIC KEY') { const item: PemItem = { title: 'Public key', rows: [], notes: [], der: b }; publicKey(new Reader(b), readDer(b), item); out.push(item); }
    else out.push({ title: kind.slice(0, 1) + kind.slice(1).toLowerCase(), rows: [], notes: ['CMDUS cannot read this kind of data.'] });
  }
  if (!out.length) throw new Error('Paste text with a line such as `-----BEGIN CERTIFICATE-----`.');
  const certs = out.filter(x => x.title === 'Certificate'), row = (x: PemItem, k: string) => x.rows.find(q => q[0] === k)?.[1].replace(/ \(itself\)$/, '');
  certs.forEach((c, i) => { if (i && row(certs[i - 1], 'Signed by') !== row(c, 'For')) c.notes.push('It did not sign the certificate before it. In a file for a server, each certificate is followed by the one that signed it.'); });
  return out;
}

function trustedEnd(b: Uint8Array) {
  const n = b[1] & 127;
  if (b[1] < 128) return 2 + b[1];
  let len = 0;
  for (let i = 0; i < Math.min(n, 4); i++) len = len * 256 + b[2 + i];
  return 2 + n + len;
}

/** SHA-256 as `openssl x509 -fingerprint -sha256` prints it. */
export async function fingerprint(der: Uint8Array): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', der.slice().buffer));
  return Array.from(d, x => x.toString(16).padStart(2, '0')).join(':').toUpperCase();
}
