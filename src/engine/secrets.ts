/** Detects credentials pasted into a command so the UI can warn and redact. */
const RULES: { kind: string; re: RegExp }[] = [
  { kind: 'AWS access key ID', re: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { kind: 'GitHub token', re: /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}\b|\bgithub_pat_[A-Za-z0-9_]{40,}\b/g },
  { kind: 'API secret key', re: /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{20,}\b/g },
  { kind: 'Slack token', re: /\bxox[abposr]-[A-Za-z0-9-]{10,}\b/g },
  { kind: 'Google API key', re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { kind: 'Private key', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
  { kind: 'Bearer token', re: /\bBearer\s+[A-Za-z0-9._~+/-]{16,}=*/g },
  { kind: 'JSON Web Token', re: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g },
  { kind: 'Password argument', re: /(--password[= ]|\bpassword=|:\/\/[^/\s:@]+:)[^\s@'"]{3,}/gi },
  { kind: 'Password argument', re: /-pass(?:in|out)?\s+["']?pass:[^\s'"$]{3,}/g },
  { kind: 'Password argument', re: /--proxy-auth[= ]\s*["']?[^\s:'"$]+:[^\s'"$]{3,}/g },
  { kind: 'Password argument', re: /\bsshpass\s+(?:-v\s+)?-p\s*(?!\{\{)[^\s$]{3,}/g },
  { kind: 'Password argument', re: /\bssh-keygen\b[^\n;|&]*?\s-[NP]\s*(?!["']{2}|["']?\$|\{\{)[^\s$]{3,}/g },
  { kind: 'Sensitive variable', re: /\b[A-Z0-9_]*(SECRET|TOKEN|PASSWORD|PASSWD|API_KEY|APIKEY)[A-Z0-9_]*=\S+/g },
];

export function findSecrets(src: string): { kind: string; start: number; end: number }[] {
  const out: { kind: string; start: number; end: number }[] = [];
  for (const { kind, re } of RULES) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(src))) {
      if (!out.some(o => m!.index < o.end && m!.index + m![0].length > o.start)) out.push({ kind, start: m.index, end: m.index + m[0].length });
      if (m[0].length === 0) re.lastIndex++;
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

export function redact(src: string): string {
  let out = src;
  for (const s of findSecrets(src).reverse()) out = out.slice(0, s.start) + '[REDACTED]' + out.slice(s.end);
  return out;
}
