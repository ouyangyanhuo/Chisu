import { createHash } from "node:crypto";
import type { ClientMeta } from "@/lib/request";
import type {
  AdminQuestion,
  DeviceBatteryMeta,
  DeviceMeta,
  DeviceNetworkMeta,
  ProxySignal,
  VisitorSighting,
} from "@/lib/types";

/** 常见云厂商 / VPS / 代理机房 ASN（不代表绝对恶意，仅作代理辅助信号） */
const DATACENTER_ASNS: Record<string, string> = {
  AS13335: "Cloudflare",
  AS14061: "DigitalOcean",
  AS16509: "Amazon AWS",
  AS14618: "Amazon AWS",
  AS15169: "Google Cloud",
  AS396982: "Google Cloud",
  AS8075: "Microsoft Azure",
  AS20473: "Vultr / Choopa",
  AS63949: "Akamai / Linode",
  AS24940: "Hetzner",
  AS16276: "OVHcloud",
  AS31898: "Oracle Cloud",
  AS45102: "Alibaba Cloud (Intl)",
  AS37963: "Alibaba Cloud",
  AS132203: "Tencent Cloud (Intl)",
  AS45090: "Tencent Cloud",
  AS25820: "IT7 / Bandwagon",
  AS36352: "ColoCrossing",
  AS9009: "M247",
  AS60781: "Leaseweb",
  AS28753: "Leaseweb",
  AS51167: "Contabo",
  AS906: "DMIT",
  AS198093: "Mullvad",
  AS212238: "Datacamp / CDN77",
  AS40676: "Psychz",
  AS8100: "QuadraNet",
  AS21859: "Zenlayer",
  AS55960: "Beijing Guanghuan (AWS CN)",
};

/** 属于同一大中华区 UTC+8 时区组，避免 Asia/Shanghai 与 Asia/Chongqing 等误报 */
const CHINA_TZ_GROUP = new Set([
  "Asia/Shanghai",
  "Asia/Chongqing",
  "Asia/Harbin",
  "Asia/Urumqi",
  "Asia/Hong_Kong",
  "Asia/Macau",
  "Asia/Taipei",
  "PRC",
]);

const CHINESE_REGIONS = new Set(["CN", "HK", "MO", "TW", "SG", "MY"]);

const IPV4_RE =
  /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;
const IPV6_RE = /^[0-9a-f:]{3,45}$/i;

export function isPrivateOrLocalIp(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (
    lower === "unknown" ||
    lower === "::1" ||
    lower === "localhost" ||
    lower.endsWith(".local")
  ) {
    return true;
  }
  if (IPV4_RE.test(lower)) {
    const [a, b] = lower.split(".").map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (lower.startsWith("fe80:") || lower.startsWith("fc") || lower.startsWith("fd")) {
    return true;
  }
  return false;
}

export function isDatacenterAsn(asn: string | null | undefined): string | null {
  if (!asn) return null;
  return DATACENTER_ASNS[asn.toUpperCase()] ?? null;
}

function hashClientId(raw: string): string {
  const salt = process.env.IP_SALT ?? "local-salt";
  return createHash("sha256")
    .update(`${salt}:client:${raw}`)
    .digest("hex")
    .slice(0, 32);
}

function cleanStr(value: unknown, maxLen: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

function cleanNum(value: unknown, min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (value < min || value > max) return null;
  return Math.round(value * 100) / 100;
}

function cleanBool(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}

function cleanStrList(value: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    const s = cleanStr(item, maxLen);
    if (s && !seen.has(s)) {
      seen.add(s);
      out.push(s);
      if (out.length >= maxItems) break;
    }
  }
  return out;
}

function cleanWebrtcIps(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    const s = cleanStr(item, 64)?.replace(/^::ffff:/i, "");
    if (!s) continue;
    const valid = IPV4_RE.test(s) || (s.includes(":") && IPV6_RE.test(s));
    if (!valid || isPrivateOrLocalIp(s) || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
    if (out.length >= 8) break;
  }
  return out;
}

function cleanReferrer(value: unknown): string | null {
  const s = cleanStr(value, 512);
  if (!s) return null;
  try {
    const url = new URL(s);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString().slice(0, 512);
  } catch {
    return null;
  }
}

function cleanLandingPath(value: unknown): string | null {
  const s = cleanStr(value, 256);
  if (!s || !s.startsWith("/")) return null;
  return s;
}

export interface ParsedTelemetry {
  clientId: string | null;
  deviceHash: string | null;
  deviceMeta: DeviceMeta | null;
  webrtcIps: string[];
  firstReferrer: string | null;
  landingPath: string | null;
  proxySignals: ProxySignal[];
}

/**
 * 安全解析前端隐藏提交的遥测载荷，并与服务端不可伪造头合并做代理/伪装交叉检测。
 * 任何解析失败均安全降级，绝不阻断正常投信。
 */
export function parseClientTelemetry(
  rawInput: unknown,
  serverMeta: ClientMeta,
): ParsedTelemetry {
  let raw: Record<string, unknown> = {};
  if (typeof rawInput === "string" && rawInput.length > 0 && rawInput.length <= 24_000) {
    try {
      const parsed = JSON.parse(rawInput);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        raw = parsed as Record<string, unknown>;
      }
    } catch {
      raw = {};
    }
  }

  const rawClientId = cleanStr(raw.clientId, 64);
  const clientId =
    rawClientId && /^[a-z0-9-]{8,64}$/i.test(rawClientId)
      ? hashClientId(rawClientId)
      : null;

  const rawDeviceHash = cleanStr(raw.deviceHash, 64);
  const deviceHash =
    rawDeviceHash && /^[a-f0-9]{16,64}$/i.test(rawDeviceHash)
      ? rawDeviceHash.toLowerCase()
      : null;

  const webrtcIps = cleanWebrtcIps(raw.webrtcIps);

  const firstReferrer =
    cleanReferrer(raw.firstReferrer) ?? cleanReferrer(serverMeta.referer);
  const landingPath = cleanLandingPath(raw.landingPath);

  const rawMeta =
    raw.deviceMeta && typeof raw.deviceMeta === "object" && !Array.isArray(raw.deviceMeta)
      ? (raw.deviceMeta as Record<string, unknown>)
      : {};

  let battery: DeviceBatteryMeta | null = null;
  if (rawMeta.battery && typeof rawMeta.battery === "object") {
    const b = rawMeta.battery as Record<string, unknown>;
    const charging = cleanBool(b.charging);
    const level = cleanNum(b.level, 0, 1);
    const chargingTime = cleanNum(b.chargingTime, -1, 1_000_000);
    if (charging !== null && level !== null) {
      battery = {
        charging,
        level,
        chargingTime: chargingTime ?? -1,
      };
    }
  }

  let network: DeviceNetworkMeta | null = null;
  if (rawMeta.network && typeof rawMeta.network === "object") {
    const n = rawMeta.network as Record<string, unknown>;
    const effectiveType = cleanStr(n.effectiveType, 16) ?? undefined;
    const rtt = cleanNum(n.rtt, 0, 60_000) ?? undefined;
    const downlink = cleanNum(n.downlink, 0, 10_000) ?? undefined;
    if (effectiveType || rtt !== undefined || downlink !== undefined) {
      network = { effectiveType, rtt, downlink };
    }
  }

  const deviceMeta: DeviceMeta = {
    gpuRenderer: cleanStr(rawMeta.gpuRenderer, 160),
    gpuVendor: cleanStr(rawMeta.gpuVendor, 96),
    screen: cleanStr(rawMeta.screen, 48),
    screenExtended: cleanBool(rawMeta.screenExtended),
    colorGamut: cleanStr(rawMeta.colorGamut, 16),
    hdr: cleanBool(rawMeta.hdr),
    colorScheme: cleanStr(rawMeta.colorScheme, 16),
    pointer: cleanStr(rawMeta.pointer, 16),
    anyHover: cleanBool(rawMeta.anyHover),
    battery,
    cpuCores: cleanNum(rawMeta.cpuCores, 1, 256),
    memoryGb: cleanNum(rawMeta.memoryGb, 0.25, 1024),
    maxTouchPoints: cleanNum(rawMeta.maxTouchPoints, 0, 64),
    platform: cleanStr(rawMeta.platform, 48),
    timezone: cleanStr(rawMeta.timezone, 64),
    tzOffset: cleanNum(rawMeta.tzOffset, -840, 840),
    languages: cleanStrList(rawMeta.languages, 8, 24),
    network,
    canvasHash: cleanStr(rawMeta.canvasHash, 32),
    audioHash: cleanStr(rawMeta.audioHash, 32),
    fonts: cleanStrList(rawMeta.fonts, 80, 48),
    fontProfile: cleanStrList(rawMeta.fontProfile, 16, 40),
    extensions: cleanStrList(rawMeta.extensions, 20, 48),
    adBlock: cleanBool(rawMeta.adBlock),
    acceptLanguage: serverMeta.acceptLanguage,
    secChUa: serverMeta.secChUa,
    secChUaPlatform: serverMeta.secChUaPlatform,
    secChUaMobile: serverMeta.secChUaMobile,
  };

  const hasAnyMeta = Object.values(deviceMeta).some((v) => {
    if (v === null || v === undefined) return false;
    if (Array.isArray(v)) return v.length > 0;
    return true;
  });

  const normalizedMeta = hasAnyMeta ? deviceMeta : null;
  const proxySignals = detectProxySignals(serverMeta, normalizedMeta, webrtcIps);

  return {
    clientId,
    deviceHash,
    deviceMeta: normalizedMeta,
    webrtcIps,
    firstReferrer,
    landingPath,
    proxySignals,
  };
}

function sameTimezone(clientTz: string, ipTz: string): boolean {
  if (clientTz === ipTz) return true;
  if (CHINA_TZ_GROUP.has(clientTz) && CHINA_TZ_GROUP.has(ipTz)) return true;
  return false;
}

function detectClaimedOs(ua: string | null, chPlatform: string | null): string | null {
  const p = (chPlatform ?? "").toLowerCase();
  if (p.includes("windows")) return "Windows";
  if (p.includes("macos") || p.includes("mac os")) return "macOS";
  if (p.includes("android")) return "Android";
  if (p.includes("ios")) return "iOS";
  if (p.includes("linux")) return "Linux";

  const u = (ua ?? "").toLowerCase();
  if (!u) return null;
  if (u.includes("iphone") || u.includes("ipad")) return "iOS";
  if (u.includes("android")) return "Android";
  if (u.includes("windows nt")) return "Windows";
  if (u.includes("mac os x") || u.includes("macintosh")) return "macOS";
  if (u.includes("linux")) return "Linux";
  return null;
}

/** 代理 / VPN / 环境伪装交叉检测 */
export function detectProxySignals(
  serverMeta: ClientMeta,
  deviceMeta: DeviceMeta | null,
  webrtcIps: string[],
): ProxySignal[] {
  const signals: ProxySignal[] = [];

  // 1. WebRTC 暴露与 HTTP 不同的公网 IP（强证据）
  if (webrtcIps.length > 0 && !isPrivateOrLocalIp(serverMeta.ip)) {
    const leaked = webrtcIps.filter((ip) => ip !== serverMeta.ip);
    if (leaked.length > 0) {
      signals.push({
        code: "webrtc_leak",
        label: "WebRTC 暴露直连 IP",
        detail: `WebRTC 探测到 ${leaked.join("、")}，与 HTTP 来址 ${serverMeta.ip} 不符`,
        severity: "high",
      });
    }
  }

  // 2. 客户端时区 vs 服务端 IP 所属时区冲突
  const clientTz = deviceMeta?.timezone ?? null;
  if (clientTz && serverMeta.ipTimezone && !sameTimezone(clientTz, serverMeta.ipTimezone)) {
    signals.push({
      code: "timezone_mismatch",
      label: "时区与 IP 归属冲突",
      detail: `终端时区 ${clientTz}，但出口 IP 时区为 ${serverMeta.ipTimezone}`,
      severity: "high",
    });
  }

  // 3. 系统语言与出口国家/地区冲突
  const langs = deviceMeta?.languages ?? [];
  const primaryLang = (langs[0] ?? serverMeta.acceptLanguage?.split(",")[0] ?? "").toLowerCase();
  if (
    primaryLang.startsWith("zh") &&
    serverMeta.ipCountry &&
    !CHINESE_REGIONS.has(serverMeta.ipCountry)
  ) {
    signals.push({
      code: "lang_region_mismatch",
      label: "中文环境但海外出口",
      detail: `首选语言 ${primaryLang}，出口 IP 位于 ${serverMeta.ipCountry}`,
      severity: "medium",
    });
  }

  // 4. 数据中心 / 云服务商 ASN
  const dcName = isDatacenterAsn(serverMeta.ipAsn);
  if (dcName && serverMeta.ipAsn) {
    signals.push({
      code: "datacenter_asn",
      label: "机房 / 云厂商 ASN",
      detail: `${serverMeta.ipAsn}（${dcName}），常见于代理节点或云服务器`,
      severity: "medium",
    });
  }

  // 5. UA 声称系统与 GPU / 预装字体系统特征自相矛盾
  const claimedOs = detectClaimedOs(serverMeta.userAgent, serverMeta.secChUaPlatform);
  const gpu = (deviceMeta?.gpuRenderer ?? "").toLowerCase();
  const fontProfile = deviceMeta?.fontProfile ?? [];

  if (claimedOs) {
    const hasMacFonts = fontProfile.includes("macOS");
    const hasWinFonts = fontProfile.includes("Windows");
    const hasAppleGpu = gpu.includes("apple m") || gpu.includes("apple gpu");
    const hasDirect3d = gpu.includes("direct3d") || gpu.includes("d3d11");

    if (claimedOs === "Windows" && (hasAppleGpu || (hasMacFonts && !hasWinFonts))) {
      signals.push({
        code: "os_mismatch",
        label: "系统声称与硬件/字体矛盾",
        detail: `请求声称 Windows，但设备特征指向 macOS（${deviceMeta?.gpuRenderer || "预装字体"}）`,
        severity: "high",
      });
    } else if (claimedOs === "macOS" && (hasDirect3d || (hasWinFonts && !hasMacFonts))) {
      signals.push({
        code: "os_mismatch",
        label: "系统声称与硬件/字体矛盾",
        detail: `请求声称 macOS，但设备特征指向 Windows（${deviceMeta?.gpuRenderer || "预装字体"}）`,
        severity: "high",
      });
    } else if (claimedOs === "Linux" && (hasAppleGpu || hasDirect3d)) {
      signals.push({
        code: "os_mismatch",
        label: "系统声称与显卡特征矛盾",
        detail: `请求声称 Linux，但 WebGL 渲染器为 ${deviceMeta?.gpuRenderer}`,
        severity: "high",
      });
    }
  }

  return signals;
}

export interface ClusterIpEntry {
  ip: string;
  ipRegion: string | null;
  ipAsn: string | null;
  source: "submit" | "visit" | "webrtc";
  isProxySuspect: boolean;
  firstSeenAt: string;
  lastSeenAt: string;
  count: number;
}

export interface VisitorCluster {
  clusterId: string;
  questionIds: string[];
  letterCount: number;
  visitorHashes: string[];
  clientIds: string[];
  deviceHashes: string[];
  /** 强关联把这些信串在一起的原因 */
  matchReasons: string[];
  /** 仅共享 IP 但无强关联键的外部信件数量（辅助参考，提示共享网络可能） */
  weakSharedIpCount: number;
  ipTimeline: ClusterIpEntry[];
  distinctIps: string[];
  /** 与代理/机房 IP 相对照，疑似直连或不同于当前代理出口的 IP */
  directCandidateIps: string[];
  hasProxySignal: boolean;
  hasWebrtcLeak: boolean;
  hasReturnVisitNewIp: boolean;
}

export interface ClusterAnalysis {
  clustersById: Map<string, VisitorCluster>;
  clusterByQuestionId: Map<string, VisitorCluster>;
}

/**
 * 多因子“串并案”传递聚类（Union-Find）：
 * - 强关联键：visitorHash（Cookie）、clientId（LocalStorage）、deviceHash（硬件+字体指纹）
 * - 合并该簇下所有投信 IP、回访 /api/mine 捕获的 IP 以及 WebRTC 泄露 IP
 */
export function buildVisitorClusters(
  questions: AdminQuestion[],
  sightings: VisitorSighting[],
): ClusterAnalysis {
  const n = questions.length;
  const parent = Array.from({ length: n }, (_, i) => i);

  function find(x: number): number {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  }

  function union(a: number, b: number) {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  }

  const byVisitor = new Map<string, number>();
  const byClient = new Map<string, number>();
  const byDevice = new Map<string, number>();

  for (let i = 0; i < n; i++) {
    const q = questions[i];
    if (q.visitorHash) {
      const prev = byVisitor.get(q.visitorHash);
      if (prev !== undefined) union(prev, i);
      else byVisitor.set(q.visitorHash, i);
    }
    if (q.clientId) {
      const prev = byClient.get(q.clientId);
      if (prev !== undefined) union(prev, i);
      else byClient.set(q.clientId, i);
    }
    if (q.deviceHash) {
      const prev = byDevice.get(q.deviceHash);
      if (prev !== undefined) union(prev, i);
      else byDevice.set(q.deviceHash, i);
    }
  }

  // 分组
  const groups = new Map<number, AdminQuestion[]>();
  for (let i = 0; i < n; i++) {
    const root = find(i);
    const list = groups.get(root);
    if (list) list.push(questions[i]);
    else groups.set(root, [questions[i]]);
  }

  // 按 visitorHash / clientId 索引回访记录，便于 O(1) 挂载到簇
  const sightingsByVisitor = new Map<string, VisitorSighting[]>();
  const sightingsByClient = new Map<string, VisitorSighting[]>();
  for (const s of sightings) {
    if (s.visitorHash) {
      const list = sightingsByVisitor.get(s.visitorHash);
      if (list) list.push(s);
      else sightingsByVisitor.set(s.visitorHash, [s]);
    }
    if (s.clientId) {
      const list = sightingsByClient.get(s.clientId);
      if (list) list.push(s);
      else sightingsByClient.set(s.clientId, [s]);
    }
  }

  // 统计全局每个 IP 对应的信件集合，用于计算弱关联
  const questionsByIp = new Map<string, Set<string>>();
  for (const q of questions) {
    if (q.ip && !isPrivateOrLocalIp(q.ip)) {
      const set = questionsByIp.get(q.ip) ?? new Set<string>();
      set.add(q.id);
      questionsByIp.set(q.ip, set);
    }
  }

  const clustersById = new Map<string, VisitorCluster>();
  const clusterByQuestionId = new Map<string, VisitorCluster>();

  for (const members of groups.values()) {
    const visitorSet = new Set<string>();
    const clientSet = new Set<string>();
    const deviceSet = new Set<string>();
    const strongKeys: string[] = [];

    const visitorCounts = new Map<string, number>();
    const clientCounts = new Map<string, number>();
    const deviceCounts = new Map<string, number>();

    for (const m of members) {
      if (m.visitorHash) {
        visitorSet.add(m.visitorHash);
        strongKeys.push(`v:${m.visitorHash.slice(0, 10)}`);
        visitorCounts.set(m.visitorHash, (visitorCounts.get(m.visitorHash) ?? 0) + 1);
      }
      if (m.clientId) {
        clientSet.add(m.clientId);
        strongKeys.push(`c:${m.clientId.slice(0, 10)}`);
        clientCounts.set(m.clientId, (clientCounts.get(m.clientId) ?? 0) + 1);
      }
      if (m.deviceHash) {
        deviceSet.add(m.deviceHash);
        strongKeys.push(`d:${m.deviceHash.slice(0, 10)}`);
        deviceCounts.set(m.deviceHash, (deviceCounts.get(m.deviceHash) ?? 0) + 1);
      }
    }

    strongKeys.sort();
    const clusterId = strongKeys[0] ?? `q:${members[0].id.slice(0, 10)}`;

    const matchReasons: string[] = [];
    if ([...visitorCounts.values()].some((c) => c > 1)) {
      matchReasons.push("Cookie 访客标识一致");
    }
    if ([...clientCounts.values()].some((c) => c > 1)) {
      matchReasons.push("LocalStorage 凭据一致");
    }
    if ([...deviceCounts.values()].some((c) => c > 1)) {
      matchReasons.push("硬件/字体设备指纹一致");
    }

    // 合并该簇所有 IP 轨迹（投信 + 回访 + WebRTC 泄露）
    const ipEntryMap = new Map<string, ClusterIpEntry>();
    const submitIpSet = new Set<string>();
    const proxyIpSet = new Set<string>();

    function pushIp(params: {
      ip: string;
      ipRegion: string | null;
      ipAsn: string | null;
      source: "submit" | "visit" | "webrtc";
      isProxySuspect: boolean;
      at: string;
    }) {
      const key = `${params.ip}|${params.source}`;
      const existing = ipEntryMap.get(key);
      if (existing) {
        existing.count += 1;
        if (Date.parse(params.at) < Date.parse(existing.firstSeenAt)) {
          existing.firstSeenAt = params.at;
        }
        if (Date.parse(params.at) > Date.parse(existing.lastSeenAt)) {
          existing.lastSeenAt = params.at;
        }
        if (!existing.ipRegion && params.ipRegion) existing.ipRegion = params.ipRegion;
        if (!existing.ipAsn && params.ipAsn) existing.ipAsn = params.ipAsn;
        if (params.isProxySuspect) existing.isProxySuspect = true;
      } else {
        ipEntryMap.set(key, {
          ip: params.ip,
          ipRegion: params.ipRegion,
          ipAsn: params.ipAsn,
          source: params.source,
          isProxySuspect: params.isProxySuspect,
          firstSeenAt: params.at,
          lastSeenAt: params.at,
          count: 1,
        });
      }
    }

    let hasProxySignal = false;
    let hasWebrtcLeak = false;

    for (const m of members) {
      const hasSignals = m.proxySignals.length > 0;
      if (hasSignals) hasProxySignal = true;
      if (m.proxySignals.some((s) => s.code === "webrtc_leak")) {
        hasWebrtcLeak = true;
      }

      if (m.ip && m.ip !== "unknown") {
        submitIpSet.add(m.ip);
        const suspect = hasSignals || Boolean(isDatacenterAsn(m.ipAsn));
        if (suspect) proxyIpSet.add(m.ip);
        pushIp({
          ip: m.ip,
          ipRegion: m.ipRegion,
          ipAsn: m.ipAsn,
          source: "submit",
          isProxySuspect: suspect,
          at: m.createdAt,
        });
      }

      for (const wIp of m.webrtcIps) {
        if (wIp && wIp !== m.ip) {
          hasWebrtcLeak = true;
          pushIp({
            ip: wIp,
            ipRegion: null,
            ipAsn: null,
            source: "webrtc",
            isProxySuspect: false,
            at: m.createdAt,
          });
        }
      }
    }

    // 挂载回访 sightings
    const seenSightingIds = new Set<string>();
    const clusterSightings: VisitorSighting[] = [];
    for (const vh of visitorSet) {
      for (const s of sightingsByVisitor.get(vh) ?? []) {
        if (!seenSightingIds.has(s.id)) {
          seenSightingIds.add(s.id);
          clusterSightings.push(s);
        }
      }
    }
    for (const cid of clientSet) {
      for (const s of sightingsByClient.get(cid) ?? []) {
        if (!seenSightingIds.has(s.id)) {
          seenSightingIds.add(s.id);
          clusterSightings.push(s);
        }
      }
    }

    let hasReturnVisitNewIp = false;
    for (const s of clusterSightings) {
      if (!s.ip || s.ip === "unknown") continue;
      if (s.source === "visit" && submitIpSet.size > 0 && !submitIpSet.has(s.ip)) {
        hasReturnVisitNewIp = true;
      }
      const suspect = Boolean(isDatacenterAsn(s.ipAsn)) || proxyIpSet.has(s.ip);
      pushIp({
        ip: s.ip,
        ipRegion: s.ipRegion,
        ipAsn: s.ipAsn,
        source: s.source,
        isProxySuspect: suspect,
        at: s.seenAt,
      });
    }

    const ipTimeline = [...ipEntryMap.values()].sort(
      (a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt),
    );

    const distinctIps = [...new Set(ipTimeline.map((e) => e.ip))];
    const directCandidateIps = [
      ...new Set(
        ipTimeline
          .filter((e) => !e.isProxySuspect && !isPrivateOrLocalIp(e.ip))
          .map((e) => e.ip),
      ),
    ];

    // 计算仅共享 IP 的外部信件数（辅助弱关联）
    const memberIdSet = new Set(members.map((m) => m.id));
    const weakExternalIds = new Set<string>();
    for (const ip of distinctIps) {
      for (const qid of questionsByIp.get(ip) ?? []) {
        if (!memberIdSet.has(qid)) weakExternalIds.add(qid);
      }
    }

    const cluster: VisitorCluster = {
      clusterId,
      questionIds: members.map((m) => m.id),
      letterCount: members.length,
      visitorHashes: [...visitorSet],
      clientIds: [...clientSet],
      deviceHashes: [...deviceSet],
      matchReasons,
      weakSharedIpCount: weakExternalIds.size,
      ipTimeline,
      distinctIps,
      directCandidateIps,
      hasProxySignal,
      hasWebrtcLeak,
      hasReturnVisitNewIp,
    };

    clustersById.set(clusterId, cluster);
    for (const m of members) {
      clusterByQuestionId.set(m.id, cluster);
    }
  }

  return { clustersById, clusterByQuestionId };
}
