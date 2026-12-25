/** The few things Rust's standard library and serde_json do that JavaScript does another way. */

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

const byCodePoint = (a: string, b: string) => {
  const [x, y] = [Array.from(a), Array.from(b)];
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = x[i]!.codePointAt(0)! - y[i]!.codePointAt(0)!;
    if (d) return d;
  }
  return x.length - y.length;
};

/** A value as serde_json prints it: no spaces, keys in order. */
export function display(value: Json): string {
  if (Array.isArray(value)) return `[${value.map(display).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort(byCodePoint).map((k) => `${JSON.stringify(k)}:${display(value[k]!)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

/** `str::trim`: Unicode's white space, which is not quite JavaScript's. */
export const trim = (text: string) => text.replace(/^\p{White_Space}+|\p{White_Space}+$/gu, '');

export const saturatingSub = (a: number, b: number) => Math.max(0, a - b);

const U64 = (1n << 64n) - 1n;
const rotl = (x: bigint, by: bigint) => ((x << by) | (x >> (64n - by))) & U64;

/** `DefaultHasher` over a `str`: SipHash-1-3 with no key, over the bytes and a closing 0xff. */
export function hashStr(utf8: Uint8Array): bigint {
  const bytes = new Uint8Array(utf8.length + 1);
  bytes.set(utf8);
  bytes[utf8.length] = 0xff;
  let v0 = 0x736f6d6570736575n;
  let v1 = 0x646f72616e646f6dn;
  let v2 = 0x6c7967656e657261n;
  let v3 = 0x7465646279746573n;
  const round = () => {
    v0 = (v0 + v1) & U64; v1 = rotl(v1, 13n) ^ v0; v0 = rotl(v0, 32n);
    v2 = (v2 + v3) & U64; v3 = rotl(v3, 16n) ^ v2;
    v0 = (v0 + v3) & U64; v3 = rotl(v3, 21n) ^ v0;
    v2 = (v2 + v1) & U64; v1 = rotl(v1, 17n) ^ v2; v2 = rotl(v2, 32n);
  };
  const whole = bytes.length - (bytes.length % 8);
  const word = (at: number, n: number) => {
    let w = 0n;
    for (let i = n - 1; i >= 0; i--) w = (w << 8n) | BigInt(bytes[at + i]!);
    return w;
  };
  const take = (w: bigint) => {
    v3 ^= w;
    round();
    v0 ^= w;
  };
  for (let at = 0; at < whole; at += 8) take(word(at, 8));
  take((BigInt(bytes.length & 0xff) << 56n) | word(whole, bytes.length - whole));
  v2 ^= 0xffn;
  round();
  round();
  round();
  return v0 ^ v1 ^ v2 ^ v3;
}
