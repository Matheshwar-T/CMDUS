import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import { redact } from '../src/engine/secrets';
import type { SyntaxNode } from '../src/engine/types';
import { fingerprint, readPem } from '../src/toolbox/pem';
import sheets from '../data/cheatsheets.json';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const said = (s: string) => explain(s, 'bash').diagnostics.map(d => d.message).join('\n');
const unknown = (s: string) => flat(explain(s, 'bash').nodes).filter(n => n.confidence === 'unknown').map(n => n.raw);

// Made for these tests with OpenSSL 3.5. The keys were not kept.
const CHAIN = `-----BEGIN CERTIFICATE-----
MIIC5zCCAc+gAwIBAgIUHo6zpWBiakSWLb5OOQiGJTjCaKIwDQYJKoZIhvcNAQEL
BQAwNjELMAkGA1UEBhMCREUxFTATBgNVBAoMDEV4YW1wbGUgw5ZyZzEQMA4GA1UE
AwwHVGVzdCBDQTAeFw0yNjEyMjQxMDIzMzZaFw0yNzAzMjQxMDIzMzZaMBYxFDAS
BgNVBAMMC2V4YW1wbGUub3JnMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEBV4g
ELkjmgzXYmwCOtAHkdj2h5LjDQom1o6oekT7Ec225dsDmTVVyiSBgX998fa9UbD5
XypD7r7YpusdRDb1AaOB1zCB1DBjBgNVHREEXDBaggtleGFtcGxlLm9yZ4INKi5l
eGFtcGxlLm9yZ4cEwAACB4cQIAENuAAAAAAAAAAAAAAAAYENYUBleGFtcGxlLm9y
Z4YVaHR0cHM6Ly9leGFtcGxlLm9yZy94MB0GA1UdJQQWMBQGCCsGAQUFBwMBBggr
BgEFBQcDAjAOBgNVHQ8BAf8EBAMCB4AwHQYDVR0OBBYEFAjUd6KnMrounQdafQRk
08q6Kh2HMB8GA1UdIwQYMBaAFGCk4ifJa7vhfIPTkd9Hez6rDH9HMA0GCSqGSIb3
DQEBCwUAA4IBAQCiSsVPD9m2gzX5cYE09w6FICgSDdTBBSwARFUN6ZUdjWGlciax
WC0kWHZOij7Su2izYMutJVYcP/BQl8MFDcAdQ++Yy2H7xVpK5dKoWue7fItFxkOo
U+v9PLOmUycGJO5DdVd7gWZKDe/T70PH8IWnk80+wLdy6ykdWqqzZKx7kBU3q34u
jRi/8EgsPpoVloijyDRt0SUQYxr3RnMA+X0RkHj0YZoFOUKG1n/m6IoosI6uH0GY
IH5X5GLxaEMMI+udAMLtX2EZsDPI1odhLAXeeoBap34vDvxln016WcKMThSekTGp
kcmcscHvY3mXFuB1PQuEEAmSz1igUH7F9zZ7
-----END CERTIFICATE-----
-----BEGIN CERTIFICATE-----
MIIDPzCCAiegAwIBAgIUaxdpMrFxqjpw1/aGarPSr5DXPzYwDQYJKoZIhvcNAQEL
BQAwNjELMAkGA1UEBhMCREUxFTATBgNVBAoMDEV4YW1wbGUgw5ZyZzEQMA4GA1UE
AwwHVGVzdCBDQTAeFw0yNjEyMjQxMDIzMzZaFw0zNjEyMjExMDIzMzZaMDYxCzAJ
BgNVBAYTAkRFMRUwEwYDVQQKDAxFeGFtcGxlIMOWcmcxEDAOBgNVBAMMB1Rlc3Qg
Q0EwggEiMA0GCSqGSIb3DQEBAQUAA4IBDwAwggEKAoIBAQCwiI5r9q7/uUKtfO0B
ZbkYkNiGl8SiDdqqaA0HgwckNwoSswmi1NFAABGA8xcC4DEiAUz7fRJ/8BAalpya
ED2GJrm4T8rZ5wcyQ6+RNXfuDnKkUZraZhcknse6m7eqD091urkzKdZF/kmZSiSX
R2Pasd5twC6jjDniLcHp3gsSAR0SYs0wMsq+NSy+q4Ad4mv8CKYji6vi/lxHuV9h
ZZXCVYoUinkTr3BHHtgu8m6pTLGbuwXnN26R2VhdGwC0E/tHcadFAy4lMi7Goyv5
IMg1rMv+miATbDiBKH1jy5ULjQxY9wsfobec5Ptaz2PalyOCuMva6XdNKPe6fZRM
p+TNAgMBAAGjRTBDMBIGA1UdEwEB/wQIMAYBAf8CAQAwDgYDVR0PAQH/BAQDAgEG
MB0GA1UdDgQWBBRgpOInyWu74XyD05HfR3s+qwx/RzANBgkqhkiG9w0BAQsFAAOC
AQEARgMo/GJXxcYTmpL2wFVkwSRHwjZbjKA3RCX5ki+iuimutHahCk9AYFmZVgSl
7pJt07rUKw0UmZManq0bMOnAbs3/W69Ezl5Z6PyON7hP1EjGjRYC0b1oe85B/l0V
sOl3x5Wqh8jly1JM3RymOJ1yZamQ0Q8iZYP3+F46rgK7OyLvWSEPHuqWKoY4UKjM
+y6uOnzBl8Or6J8RqhlhZkhAVJr2Nj2kG4iq5sFEOicsXmFrEcbzbmP2EZvbjry/
1by5o0rjwOk1cK1DzsKTRBbtCkqzMaLTOEKZPk2RVnHE87F+nL57MIfUxPJurjQt
7VHYbFy6NyAsVtGg9oAmmIrEBg==
-----END CERTIFICATE-----`;
const NO_NAMES = `-----BEGIN CERTIFICATE-----
MIICUTCCATmgAwIBAgIUHo6zpWBiakSWLb5OOQiGJTjCaKMwDQYJKoZIhvcNAQEL
BQAwNjELMAkGA1UEBhMCREUxFTATBgNVBAoMDEV4YW1wbGUgw5ZyZzEQMA4GA1UE
AwwHVGVzdCBDQTAeFw0yNjEyMjQxMDIzMzZaFw0yNzAzMjQxMDIzMzZaMBYxFDAS
BgNVBAMMC2V4YW1wbGUub3JnMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEBV4g
ELkjmgzXYmwCOtAHkdj2h5LjDQom1o6oekT7Ec225dsDmTVVyiSBgX998fa9UbD5
XypD7r7YpusdRDb1AaNCMEAwHQYDVR0OBBYEFAjUd6KnMrounQdafQRk08q6Kh2H
MB8GA1UdIwQYMBaAFGCk4ifJa7vhfIPTkd9Hez6rDH9HMA0GCSqGSIb3DQEBCwUA
A4IBAQBNDXyNF7OnL4Zlkb3f4DeUJX5/9+URpq2ogrrAKaMfe89Ma8FCDhHKx3+m
KPTAAgnGLeb6xUFeOWCCBjRulv+G8Fga0Or7e7w8WXfO5B6gDkgpzoA6xivmXir6
4i6Ty5hyPyBPTFos2ErtoszPMb694gBm64NDvFoMS1HpXNtlqlB2fsN+rrmlgvX3
dsGlnrVi4xdUFA/UiRlR5h5YelIwXr4Hd5XWxSpXAOlCOdA0Qt4jnqJV8wXkl17P
j5yoZkIxB9XZFC0tj26X0mPmDnQidSgt6zg9R856dPsionNlB7XIFF4L8Kqez8Rr
lwvV2jbWUffHSw83KzTBv+ZbmEEt
-----END CERTIFICATE-----`;
const CSR = `-----BEGIN CERTIFICATE REQUEST-----
MIIBejCCASECAQAwFjEUMBIGA1UEAwwLZXhhbXBsZS5vcmcwWTATBgcqhkjOPQIB
BggqhkjOPQMBBwNCAAQFXiAQuSOaDNdibAI60AeR2PaHkuMNCibWjqh6RPsRzbbl
2wOZNVXKJIGBf33x9r1RsPlfKkPuvtim6x1ENvUBoIGoMIGlBgkqhkiG9w0BCQ4x
gZcwgZQwYwYDVR0RBFwwWoILZXhhbXBsZS5vcmeCDSouZXhhbXBsZS5vcmeHBMAA
AgeHECABDbgAAAAAAAAAAAAAAAGBDWFAZXhhbXBsZS5vcmeGFWh0dHBzOi8vZXhh
bXBsZS5vcmcveDAdBgNVHSUEFjAUBggrBgEFBQcDAQYIKwYBBQUHAwIwDgYDVR0P
AQH/BAQDAgeAMAoGCCqGSM49BAMCA0cAMEQCICUdAxPZYJQtewtyzdDfcLLhZyOK
mmTxudpAP6O+BKQaAiA7DVkIyBhiNkEKFMqIlm6dDwi7KvQ5fMXjn5S+zUKP0A==
-----END CERTIFICATE REQUEST-----`;
const NOW = Date.UTC(2027, 0, 1);

describe('openssl', () => {
  it('explains commands and options', () => {
    for (const c of ['openssl x509 --in c.pem -noout -sha256 -fingerprint', 'openssl aes-256-cbc -d -a -pbkdf2 -in x', 'openssl verify -CAfile a -partial_chain c.pem', 'openssl s_client -connect a:443 -verify_hostname a -legacy_renegotiation </dev/null', 'openssl ts -query -data f -sha256 -cert', 'openssl cms -encrypt -in a -out b -aes256 cert.pem']) expect(unknown(c), c).toEqual([]);
    expect(unknown('openssl x509 -nonsense')).toEqual(['-nonsense']);
    expect(unknown('openssl nonsense')).not.toEqual([]);
  });

  // Each result was seen with OpenSSL 3.5.
  it('finds mistakes', () => {
    for (const [c, m] of [
      ['openssl genrsa 2048 -out k', /before `2048`/], ['openssl rand 32 -hex', /before `32`/], ['openssl dgst f -sha256', /for a file/], ['openssl verify c.pem -CAfile ca.pem', /for a file/],
      ['openssl pkey -in k -passin secret', /pass:secret/], ['openssl pkey -in k -passin pass:secret', /list of processes/], ['openssl req -new -key k -subj CN=x', /begin with `\/`/],
      ['openssl genrsa 1024', /too short/], ['openssl genrsa 256', /below 512/], ['openssl req -new -newkey rsa:1024 -keyout k', /too short/], ['openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:1024', /too short/],
      ['openssl req -new -key k -days 9', /no effect/], ['openssl req -x509 -key k -subj /CN=a', /subjectAltName/], ['openssl x509 -req -in r', /key to sign with/], ['openssl x509 -req -in r -CA c -CAkey k', /not taken over/],
      ['openssl enc -aes-256-gcm -k x', /AEAD/], ['openssl enc -aes-256-cbc -in a', /easy to guess/], ['openssl enc -d -aes-256-cbc -in a', /encrypted without it/], ['openssl enc -aes-256-cbc -K 00 -in a', /`-iv`/], ['openssl enc -aes-256-cbc -pbkdf2 -iter 5 -in a', /few rounds/],
      ['openssl dgst -verify p f', /-signature file/], ['openssl dgst -sign k a b', /one file/], ['openssl verify c.pem', /-CAfile/], ['openssl s_client -connect a:443', /waits for input/],
    ] as const) expect(said(c), c).toMatch(m);
    for (const c of ['openssl genrsa -out k 4096', 'openssl rand -hex 32', 'openssl dgst -sha256 a b', 'openssl pkey -in k -passin env:PW', 'openssl pkey -in k -passin "$PW"', 'openssl enc -base64 -in a', 'openssl base64 -d -in a', 'openssl enc -aes-128-ecb -K 00 -in a', 'echo | openssl s_client -connect a:443', 'openssl s_client -connect a:443 </dev/null 2>/dev/null | openssl x509 -noout -dates', 'openssl x509 -req -in r -CA c -CAkey k -extfile e', 'openssl enc -list', 'openssl req -in r -noout -text']) expect(said(c), c).toBe('');
  });

  it('hides passwords', () => {
    expect(redact('openssl pkey -in k -passin pass:hunter22')).not.toContain('hunter22');
    expect(redact('openssl pkey -in k -passin env:PW')).toContain('env:PW');
  });

  it('has a cheat sheet without unknown parts or hints', () => {
    const cs = sheets.find(s => s.id === 'openssl')!.sections.flatMap(s => s.blocks as { code?: string }[]).flatMap(b => b.code?.split('\n') ?? []);
    expect(cs.length).toBeGreaterThan(60);
    for (const c of cs) { expect(unknown(c), c).toEqual([]); expect(said(c), c).toBe(''); }
  });
});

describe('certificate reader', () => {
  const rows = (s: string, i = 0) => Object.fromEntries(readPem(s, NOW)[i].rows);

  // Compared with `openssl x509 -text`.
  it('reads a chain', async () => {
    const [leaf, ca] = readPem(CHAIN, NOW);
    expect(Object.fromEntries(leaf.rows)).toEqual({
      For: 'CN=example.org', 'Signed by': 'C=DE, O=Example Örg, CN=Test CA', 'Valid from': '2026-12-24 10:23 UTC', 'Valid until': '2027-03-24 10:23 UTC', 'Serial number': '1E:8E:B3:A5:60:62:6A:44:96:2D:BE:4E:39:08:86:25:38:C2:68:A2',
      Key: 'EC, P-256 (prime256v1)', 'Signed with': 'RSA with SHA-256', 'Valid for': 'DNS example.org, DNS *.example.org, IP 192.0.2.7, IP 2001:db8::1, email a@example.org, URI https://example.org/x', Use: 'TLS server, TLS client', 'Key may': 'digital signature',
    });
    expect(leaf.notes).toEqual(['It expires in 82 days.']);
    expect(rows(CHAIN, 1)).toMatchObject({ Key: 'RSA, 2048 bits', 'Is a CA': 'yes, with at most 0 further CAs below', 'Key may': 'sign certificates, sign revocation lists' });
    expect(ca.notes.join()).not.toMatch(/did not sign/);
    expect(await fingerprint(leaf.der!)).toBe('A0:21:88:C7:D4:34:ED:C4:22:A3:64:26:7E:3B:C0:5A:76:ED:B8:7E:C1:5B:68:FB:F2:54:EA:A7:69:90:6E:E8');
  });

  it('says what is wrong with a certificate', () => {
    expect(readPem(NO_NAMES, NOW)[0].notes.join()).toMatch(/no list of host names/);
    expect(readPem(CHAIN, Date.UTC(2028, 0, 1))[0].notes).toContain('This certificate has expired.');
    expect(readPem(CHAIN, Date.UTC(2020, 0, 1))[0].notes).toContain('This certificate is not valid yet.');
    expect(readPem(`${CHAIN}\n${NO_NAMES}`, NOW)[2].notes.join()).toMatch(/did not sign/);
  });

  it('reads a request', () => { expect(rows(CSR)).toMatchObject({ For: 'CN=example.org', 'Signed with': 'ECDSA with SHA-256', Use: 'TLS server, TLS client' }); });

  it('does not read private keys', () => {
    const [k] = readPem('-----BEGIN PRIVATE KEY-----\nc2VjcmV0\n-----END PRIVATE KEY-----');
    expect(JSON.stringify(k)).not.toContain('c2Vj');
    expect(k.der).toBeUndefined();
  });

  it('refuses broken data with a message, quickly', () => {
    for (const s of ['', 'x', '-----BEGIN CERTIFICATE-----\nAAAA', '-----BEGIN CERTIFICATE-----\n!\n-----END CERTIFICATE-----', '-----BEGIN CERTIFICATE-----\nMAA=\n-----END CERTIFICATE-----', 'x'.repeat(600_000)]) expect(() => readPem(s), s.slice(0, 40)).toThrow(/\w{3}/);
    const t = performance.now(), b64 = NO_NAMES.split('\n').slice(1, -1).join(''), raw = atob(b64);
    for (let i = 0; i < 3000; i++) {
      const at = (i * 7919) % raw.length, bad = raw.slice(0, at) + String.fromCharCode((i * 31) % 256) + raw.slice(at + 1);
      try { readPem(`-----BEGIN CERTIFICATE-----\n${btoa(bad)}\n-----END CERTIFICATE-----`, NOW); } catch (e) { expect((e as Error).constructor, `${i}: ${(e as Error).message}`).toBe(Error); }
    }
    for (const s of ['0\x80'.repeat(5000), '0\x82\xff\xff'.repeat(5000), '\x30\x03\x30\x01\x30']) try { readPem(`-----BEGIN CERTIFICATE-----\n${btoa(s)}\n-----END CERTIFICATE-----`); } catch { /* An error is fine here. */ }
    expect(performance.now() - t).toBeLessThan(5000);
  }, 20000);
});

it('stays fast with hostile input', () => {
  const rep = (x: string) => x.repeat(Math.floor(15000 / x.length)), t = performance.now();
  for (const c of [`openssl x509 ${rep('-in a ')}`, `openssl dgst ${rep('a ')}`, `openssl req ${rep('--x')}`, rep('openssl s_client|'), `openssl enc ${rep('-pass pass:x ')}`]) explain(c, 'bash');
  expect(performance.now() - t).toBeLessThan(5000);
}, 20000);
