import { createHash } from "node:crypto";
import { headers } from "next/headers";

export interface ClientMeta {
  /** 真实客户端 IP（优先取 Vercel 边缘注入的不可伪造头） */
  ip: string;
  /** 加盐哈希后的匿名指纹，用于限流键 */
  ipHash: string;
  /** Vercel 边缘自动附带的地理位置（国家 · 省区 · 城市），本地为 null */
  ipRegion: string | null;
  /** 请求端 User-Agent，辅助识别脚本与同设备重复投递 */
  userAgent: string | null;
}

function normalizeIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/^::ffff:/i, "");
  if (!trimmed) return null;
  return trimmed.slice(0, 64);
}

function decodeHeader(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    return decodeURIComponent(trimmed).slice(0, 64);
  } catch {
    return trimmed.slice(0, 64);
  }
}

function hashIp(ip: string): string {
  const salt = process.env.IP_SALT ?? "local-salt";
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 32);
}

/**
 * 提取来访者的真实 IP、Vercel 地理信息与 UA。
 *
 * Vercel 部署环境下：
 * - `x-real-ip` 与 `x-vercel-forwarded-for` 均由 Vercel 边缘层写入，客户端无法伪造；
 * - 若退回 `x-forwarded-for`，取**最后一段**防客户端伪造最左段绕过限流；
 * - 地理信息直接读取 Vercel 免费的 `x-vercel-ip-*` 边缘头，零额外延迟与开销。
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

  const country = decodeHeader(store.get("x-vercel-ip-country"));
  const region = decodeHeader(store.get("x-vercel-ip-country-region"));
  const city = decodeHeader(store.get("x-vercel-ip-city"));
  const parts = [country, region, city].filter(Boolean);
  const ipRegion = parts.length > 0 ? parts.join(" · ").slice(0, 128) : null;

  const rawUa = store.get("user-agent")?.trim();
  const userAgent = rawUa ? rawUa.slice(0, 256) : null;

  return {
    ip,
    ipHash: hashIp(ip),
    ipRegion,
    userAgent,
  };
}

/** 来访者的匿名指纹：供限流与轻量接口使用 */
export async function clientIpHash(): Promise<string> {
  const { ipHash } = await clientMeta();
  return ipHash;
}
