// Compact, human-typeable recovery codes using Crockford Base32.
// Encodes: seed (32 bits) + discoveries bitmask (5 bits) + worlds catalogued
// (12 bits) + a 5-bit checksum into 11 characters, formatted XXX-XXXX-XXXX.

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

function buildDecodeMap(): Record<string, number> {
  const map: Record<string, number> = {};
  for (let i = 0; i < ALPHABET.length; i++) map[ALPHABET[i]] = i;
  // Ambiguity resolutions (Crockford).
  map['O'] = 0;
  map['o'] = 0;
  map['I'] = 1;
  map['i'] = 1;
  map['L'] = 1;
  map['l'] = 1;
  return map;
}
const DECODE_MAP = buildDecodeMap();

export interface RecoveredState {
  seed: number;
  discoveries: number;
  worldsCatalogued: number;
}

export function encodeRecovery(seed: number, discoveries: number, worldsCatalogued: number): string {
  const s = seed >>> 0;
  const d = Math.max(0, Math.min(31, discoveries | 0));
  const w = Math.max(0, Math.min(4095, worldsCatalogued | 0));
  const checksum = (s + d * 7 + w * 13 + 0x55) % 32;

  let v =
    BigInt(s) |
    (BigInt(d) << 32n) |
    (BigInt(w) << 37n) |
    (BigInt(checksum) << 49n);

  const chars: string[] = [];
  for (let i = 0; i < 11; i++) {
    chars.push(ALPHABET[Number(v & 31n)]);
    v >>= 5n;
  }
  return `${chars[0]}${chars[1]}${chars[2]}-${chars[3]}${chars[4]}${chars[5]}${chars[6]}-${chars[7]}${chars[8]}${chars[9]}${chars[10]}`;
}

export function decodeRecovery(code: string): RecoveredState | null {
  const cleaned = code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (cleaned.length !== 11) return null;

  let v = 0n;
  for (let i = 10; i >= 0; i--) {
    const ch = cleaned[i];
    const idx = DECODE_MAP[ch];
    if (idx === undefined) return null;
    v |= BigInt(idx) << BigInt(i * 5);
  }

  const seed = Number(v & 0xffffffffn) >>> 0;
  const discoveries = Number((v >> 32n) & 31n);
  const worlds = Number((v >> 37n) & 4095n);
  const checksum = Number((v >> 49n) & 31n);

  const expected = (seed + discoveries * 7 + worlds * 13 + 0x55) % 32;
  if (checksum !== expected) return null;

  return { seed, discoveries, worldsCatalogued: worlds };
}
