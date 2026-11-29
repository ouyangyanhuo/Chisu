export type QuestionStatus = "pending" | "published" | "hidden";

export interface Question {
  id: string;
  body: string;
  nickname: string | null;
  status: QuestionStatus;
  answer: string | null;
  answeredAt: string | null;
  createdAt: string;
}

export interface DeviceBatteryMeta {
  charging: boolean;
  level: number;
  chargingTime: number;
}

export interface DeviceNetworkMeta {
  effectiveType?: string;
  rtt?: number;
  downlink?: number;
}

/** 后台专用：客户端硬件、外设、字体软件画像与服务端辅助请求头摘要 */
export interface DeviceMeta {
  gpuRenderer?: string | null;
  gpuVendor?: string | null;
  screen?: string | null;
  screenExtended?: boolean | null;
  colorGamut?: string | null;
  hdr?: boolean | null;
  colorScheme?: string | null;
  pointer?: string | null;
  anyHover?: boolean | null;
  battery?: DeviceBatteryMeta | null;
  cpuCores?: number | null;
  memoryGb?: number | null;
  maxTouchPoints?: number | null;
  platform?: string | null;
  timezone?: string | null;
  tzOffset?: number | null;
  languages?: string[];
  network?: DeviceNetworkMeta | null;
  canvasHash?: string | null;
  audioHash?: string | null;
  fonts?: string[];
  fontProfile?: string[];
  extensions?: string[];
  adBlock?: boolean | null;
  acceptLanguage?: string | null;
  secChUa?: string | null;
  secChUaPlatform?: string | null;
  secChUaMobile?: string | null;
}

export type ProxySignalCode =
  | "webrtc_leak"
  | "timezone_mismatch"
  | "lang_region_mismatch"
  | "datacenter_asn"
  | "os_mismatch";

export interface ProxySignal {
  code: ProxySignalCode;
  label: string;
  detail: string;
  severity: "high" | "medium";
}

export type SightingSource = "submit" | "visit";

export interface VisitorSighting {
  id: string;
  visitorHash: string;
  clientId: string | null;
  ip: string;
  ipHash: string;
  ipRegion: string | null;
  ipAsn: string | null;
  ipTimezone: string | null;
  userAgent: string | null;
  source: SightingSource;
  seenAt: string;
}

export interface NewVisitorSighting {
  visitorHash: string;
  clientId?: string | null;
  ip: string;
  ipHash: string;
  ipRegion: string | null;
  ipAsn: string | null;
  ipTimezone: string | null;
  userAgent: string | null;
  source: SightingSource;
}

/** 后台专用完整信件记录：含来源追踪与指纹信息，仅在 requireAdmin() 后可见 */
export interface AdminQuestion extends Question {
  ip: string | null;
  ipHash: string | null;
  ipRegion: string | null;
  ipAsn: string | null;
  ipTimezone: string | null;
  userAgent: string | null;
  visitorHash: string | null;
  clientId: string | null;
  deviceHash: string | null;
  deviceMeta: DeviceMeta | null;
  webrtcIps: string[];
  firstReferrer: string | null;
  landingPath: string | null;
  proxySignals: ProxySignal[];
}

export interface Stats {
  published: number;
  answered: number;
  pending: number;
}

export interface NewQuestion {
  body: string;
  nickname: string | null;
  /** 原始来访 IP（仅后台追溯恶意投信使用，公开接口绝不下发） */
  ip: string;
  ipHash: string;
  /** Vercel 边缘注入的地理信息（国家 · 省区 · 城市），本地开发时为 null */
  ipRegion: string | null;
  ipAsn?: string | null;
  ipTimezone?: string | null;
  userAgent: string | null;
  /** 访客标识的哈希，用于「只有投信人自己看得见未审的这封」及跨 IP 回访关联 */
  visitorHash: string;
  clientId?: string | null;
  deviceHash?: string | null;
  deviceMeta?: DeviceMeta | null;
  webrtcIps?: string[];
  firstReferrer?: string | null;
  landingPath?: string | null;
  proxySignals?: ProxySignal[];
}

export const MAX_BODY = 500;
export const MAX_NICKNAME = 16;
export const MAX_ANSWER = 2000;

/**
 * 限流阈值
 * 短窗：同一来源每分钟 3 次，挡连点与脚本试探
 * 长窗：同一来源每小时 5 封，挡刷屏
 * 全站：每小时 50 封，挡分布式 IP 池把库写爆
 */
export const RATE_LIMIT_PER_MINUTE = 3;
export const RATE_LIMIT_PER_HOUR = 5;
export const RATE_LIMIT_GLOBAL_PER_HOUR = 50;
