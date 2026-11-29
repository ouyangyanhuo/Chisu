import { createHash } from "node:crypto";
import { headers } from "next/headers";

export interface ClientMeta {
  /** 真实客户端 IP（优先取 Vercel 边缘注入的不可伪造头） */
  ip: string;
  /** 加盐哈希后的匿名指纹，用于限流键 */
  ipHash: string;
  /** Vercel 边缘自动附带的地理位置（国家 · 省区 · 城市），本地为 null */
  ipRegion: string | null;
  /** Vercel 边缘国家码（如 CN / US），用于代理交叉检测 */
  ipCountry: string | null;
  /** Vercel 边缘 ASN 编号（如 AS4812 / AS13335） */
  ipAsn: string | null;
  /** Vercel 边缘 IP 所属时区（如 Asia/Shanghai） */
  ipTimezone: string | null;
  /** 请求端 User-Agent，辅助识别脚本与同设备重复投递 */
  userAgent: string | null;
  /** 客户端语言偏好头 */
  acceptLanguage: string | null;
  /** Client Hints 浏览器品牌 */
  secChUa: string | null;
  /** Client Hints 操作系统平台 */
  secChUaPlatform: string | null;
  /** Client Hints 是否移动端 */
  secChUaMobile: string | null;
  /** 服务端接收到的 Referer（作为前端首跳缺失时的兜底） */
  referer: string | null;
}

function normalizeIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/^::ffff:/i, "");
  if (!trimmed) return null;
  return trimmed.slice(0, 64);
}

function decodeHeader(value: string | null, maxLen = 64): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    return decodeURIComponent(trimmed).slice(0, maxLen);
  } catch {
    return trimmed.slice(0, maxLen);
  }
}

function cleanQuotedHeader(value: string | null, maxLen = 128): string | null {
  if (!value) return null;
  const trimmed = value.trim().replace(/^"+|"+$/g, "");
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

function normalizeAsn(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().toUpperCase();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) return `AS${trimmed}`;
  if (/^AS\d+$/.test(trimmed)) return trimmed;
  return trimmed.slice(0, 32);
}

function hashIp(ip: string): string {
  const salt = process.env.IP_SALT ?? "local-salt";
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 32);
}

/**
 * 提取来访者的真实 IP、Vercel 地理/ASN/时区信息、Client Hints 与 UA。
 *
 * Vercel 部署环境下：
 * - `x-real-ip` 与 `x-vercel-forwarded-for` 均由 Vercel 边缘层写入，客户端无法伪造；
 * - 若退回 `x-forwarded-for`，取**最后一段**防客户端伪造最左段绕过限流；
 * - 地理/ASN/时区信息直接读取 Vercel 免费的 `x-vercel-ip-*` 边缘头，零额外延迟与开销。
 */
export async function clientMeta(): Promise<ClientMeta> {
  const store = await headers();
  const vercelForwarded = store.get("x-vercel-forwarded-for") ?? "";
  const forwarded = store.get("x-forwarded-for") ?? "";

  const ip =
    normalizeIp(store.get("x-real-ip")) ||
    normalizeIp(vercelForwarded.split(",").pop()) ||
    normalizeIp(forwarded.split(",").pop()) ||
    "unknown";

  const country = decodeHeader(store.get("x-vercel-ip-country"), 16);
  const region = decodeHeader(store.get("x-vercel-ip-country-region"), 64);
  const city = decodeHeader(store.get("x-vercel-ip-city"), 64);
  const parts = [country, region, city].filter(Boolean);
  const ipRegion = parts.length > 0 ? parts.join(" · ").slice(0, 128) : null;

  const ipCountry = country ? country.toUpperCase() : null;
  const ipAsn = normalizeAsn(store.get("x-vercel-ip-as-number"));
  const ipTimezone = decodeHeader(store.get("x-vercel-ip-timezone"), 64);

  const rawUa = store.get("user-agent")?.trim();
  const userAgent = rawUa ? rawUa.slice(0, 256) : null;

  const acceptLanguage = cleanQuotedHeader(store.get("accept-language"), 128);
  const secChUa = cleanQuotedHeader(store.get("sec-ch-ua"), 160);
  const secChUaPlatform = cleanQuotedHeader(store.get("sec-ch-ua-platform"), 48);
  const secChUaMobile = cleanQuotedHeader(store.get("sec-ch-ua-mobile"), 16);
  const referer = decodeHeader(store.get("referer"), 512);

  return {
    ip,
    ipHash: hashIp(ip),
    ipRegion,
    ipCountry,
    ipAsn,
    ipTimezone,
    userAgent,
    acceptLanguage,
    secChUa,
    secChUaPlatform,
    secChUaMobile,
    referer,
  };
}

/** 来访者的匿名指纹：供限流与轻量接口使用 */
export async function clientIpHash(): Promise<string> {
  const { ipHash } = await clientMeta();
  return ipHash;
}
