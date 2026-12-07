const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** Generates a 26-char Crockford Base32 time-sortable ULID using CSPRNG entropy. */
export function ulid(nowMs = Date.now()): string {
  let ts = Math.max(0, Math.floor(nowMs));
  let timePart = '';
  for (let i = 0; i < 10; i++) {
    timePart = CROCKFORD[ts % 32] + timePart;
    ts = Math.floor(ts / 32);
  }

  const rand = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(rand);
  } else {
    for (let i = 0; i < 16; i++) rand[i] = Math.floor(Math.random() * 256);
  }

  let randPart = '';
  for (let i = 0; i < 16; i++) {
    randPart += CROCKFORD[rand[i] % 32];
  }
  return timePart + randPart;
}

export type TypedIdPrefix = 'org' | 'sub' | 'usr' | 'lot' | 'led' | 'apr' | 'aud' | 'job' | 'sv' | 'pln' | 'ph';

/** Generates a Stripe-style typed ULID identifier (lowercase for URLs & APIs). */
export function newId(prefix: TypedIdPrefix): string {
  return `${prefix}_${ulid().toLowerCase()}`;
}

/** Generates a unique 4-digit numeric Org ID (1000-9999) via CSPRNG. */
export function newOrgId(existingIds: Iterable<string> = []): string {
  const existing = new Set(existingIds);
  const buf = new Uint32Array(1);
  for (let i = 0; i < 1000; i++) {
    let r: number;
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(buf);
      r = buf[0];
    } else {
      r = Math.floor(Math.random() * 0x100000000);
    }
    const cand = String(1000 + (r % 9000));
    if (!existing.has(cand)) return cand;
  }
  for (let n = 1000; n <= 9999; n++) {
    const cand = String(n);
    if (!existing.has(cand)) return cand;
  }
  return String(Date.now()).slice(-4);
}

/** Generates a 6-digit Sub-Org ID = 4-digit org ID + next unique 2-digit suffix (01-99). */
export function newSubOrgId(orgId: string, existingIds: Iterable<string> = []): string {
  const existing = new Set(existingIds);
  const digits = orgId.replace(/\D/g, '');
  const prefix = (digits || '1000').padStart(4, '0').slice(-4);
  for (let seq = 1; seq <= 99; seq++) {
    const cand = `${prefix}${String(seq).padStart(2, '0')}`;
    if (!existing.has(cand)) return cand;
  }
  return `${prefix}${String(Date.now() % 100).padStart(2, '0')}`;
}

/** Generates an 8-digit User ID = 6-digit sub-org ID + next unique 2-digit suffix (01-99). */
export function newUserId(subOrgId: string, existingIds: Iterable<string> = []): string {
  const existing = new Set(existingIds);
  const digits = subOrgId.replace(/\D/g, '');
  const normalized = digits.length === 4 ? `${digits}01` : digits;
  const prefix = (normalized || '100001').padStart(6, '0').slice(-6);
  for (let seq = 1; seq <= 99; seq++) {
    const cand = `${prefix}${String(seq).padStart(2, '0')}`;
    if (!existing.has(cand)) return cand;
  }
  return `${prefix}${String(Date.now() % 100).padStart(2, '0')}`;
}

/** Converts an organization display name into a URL/API-safe kebab slug (max 40 chars). */
export function slugify(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizeEmail(email));
}

export function normalizeDomain(domain: string): string {
  return domain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0]
    .split('?')[0]
    .replace(/\.+$/, '');
}

export const PUBLIC_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'yahoo.co.in',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'icloud.com',
  'me.com',
  'proton.me',
  'protonmail.com',
  'rediffmail.com',
  'zoho.com',
  'aol.com',
]);

export function isPublicEmailDomain(domain: string): boolean {
  return PUBLIC_EMAIL_DOMAINS.has(normalizeDomain(domain));
}

export function isValidDomain(domain: string): boolean {
  const clean = normalizeDomain(domain);
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(clean);
}
