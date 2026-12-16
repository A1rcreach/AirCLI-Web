/** 终端字节与 base64 之间（会话帧里的 data 是 base64 的原始字节） */
export function bytesToBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function base64ToBytes(b64: string): Uint8Array {
  return Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
}

/** 文本按 UTF-8 编码后切成不超过 max 字节的块（不切开多字节字符） */
export function utf8Chunks(text: string, max: number): Uint8Array[] {
  const out: Uint8Array[] = [];
  const enc = new TextEncoder();
  let cur: number[] = [];
  for (const ch of text) {
    const b = enc.encode(ch);
    if (cur.length + b.length > max && cur.length) {
      out.push(Uint8Array.from(cur));
      cur = [];
    }
    cur.push(...b);
  }
  if (cur.length) out.push(Uint8Array.from(cur));
  return out;
}
