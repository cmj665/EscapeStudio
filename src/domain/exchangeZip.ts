import { zipSync } from "fflate";
const encoder = new TextEncoder(),
  decoder = new TextDecoder("utf-8", { fatal: true });
export const MAX_PACKAGE = 64 * 1024 * 1024,
  MAX_RESOURCE = 16 * 1024 * 1024,
  MAX_ENTRIES = 256;
export const encode = (s: string) => encoder.encode(s);
export const decode = (b: Uint8Array) => decoder.decode(b);
function crc32(bytes: Uint8Array) {
  let c = 0xffffffff;
  for (const b of bytes) {
    c ^= b;
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}
function safeName(name: string) {
  return (
    /^(?:manifest\.json|project\.json|test-history\.json|assets\/[a-zA-Z0-9_.-]+|reports\/[a-zA-Z0-9_.-]+\.html)$/.test(
      name,
    ) && !name.includes("..")
  );
}
export function packFiles(files: Record<string, Uint8Array>) {
  if (
    Object.keys(files).length > MAX_ENTRIES ||
    Object.values(files).reduce((n, b) => n + b.length, 0) > MAX_PACKAGE
  )
    throw Error("资源包超过大小或条目限制");
  const bytes = zipSync(files, { level: 0 });
  if (bytes.length > MAX_PACKAGE) throw Error("资源包超过 64 MiB");
  return bytes;
}
/** v1 packages use ZIP STORE. Reject compressed/ZIP64/encrypted entries before allocation. */
export function unpackFiles(bytes: Uint8Array) {
  if (bytes.length > MAX_PACKAGE || bytes.length < 22)
    throw Error("ZIP 大小无效");
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
    u16 = (i: number) => v.getUint16(i, true),
    u32 = (i: number) => v.getUint32(i, true);
  const end = bytes.length - 22;
  if (
    u32(end) !== 0x06054b50 ||
    u16(end + 20) !== 0 ||
    u16(end + 4) ||
    u16(end + 6)
  )
    throw Error("ZIP 目录损坏或不支持的格式");
  const count = u16(end + 10),
    central = u32(end + 16),
    size = u32(end + 12);
  if (count > MAX_ENTRIES || count !== u16(end + 8) || central + size !== end)
    throw Error("ZIP 目录或条目数量无效");
  const files: Record<string, Uint8Array> = Object.create(null);
  let cursor = central,
    total = 0;
  for (let i = 0; i < count; i++) {
    if (cursor + 46 > end || u32(cursor) !== 0x02014b50)
      throw Error("ZIP 中央目录损坏");
    const flags = u16(cursor + 8),
      method = u16(cursor + 10),
      crc = u32(cursor + 16),
      compressed = u32(cursor + 20),
      length = u32(cursor + 24),
      n = u16(cursor + 28),
      extra = u16(cursor + 30),
      comment = u16(cursor + 32),
      local = u32(cursor + 42);
    const next = cursor + 46 + n + extra + comment;
    if (
      next > end ||
      method !== 0 ||
      compressed !== length ||
      (flags & ~0x800) !== 0 ||
      length > MAX_PACKAGE ||
      local + 30 > central
    )
      throw Error(
        "拒绝压缩、加密、异常压缩比例或损坏 ZIP 条目；请使用 EscapeStudio v1 导出的资源包",
      );
    const name = decode(bytes.subarray(cursor + 46, cursor + 46 + n));
    if (!safeName(name) || Object.hasOwn(files, name))
      throw Error("非法或重复 ZIP 路径：" + name);
    if (
      u32(local) !== 0x04034b50 ||
      u16(local + 6) !== flags ||
      u16(local + 8) !== method ||
      u32(local + 14) !== crc ||
      u32(local + 18) !== length ||
      u32(local + 22) !== length
    )
      throw Error("ZIP 本地条目不匹配");
    const localName = u16(local + 26),
      start = local + 30 + localName + u16(local + 28);
    if (
      start + length > central ||
      decode(bytes.subarray(local + 30, local + 30 + localName)) !== name
    )
      throw Error("ZIP 文件边界无效");
    total += length;
    if (total > MAX_PACKAGE) throw Error("解包总大小超限");
    const data = bytes.subarray(start, start + length);
    if (crc32(data) !== crc) throw Error("ZIP 校验失败：" + name);
    files[name] = data;
    cursor = next;
  }
  if (cursor !== end) throw Error("ZIP 目录长度不一致");
  return files;
}
