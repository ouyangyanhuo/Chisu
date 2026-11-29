"use client";

import type { DeviceBatteryMeta, DeviceMeta, DeviceNetworkMeta } from "@/lib/types";

const CLIENT_ID_KEY = "qasys_cid_v1";
const FIRST_TOUCH_SESSION_KEY = "qasys_ft_v1";
const FIRST_TOUCH_EVER_KEY = "qasys_ft_ever_v1";

interface FirstTouchRecord {
  referrer: string | null;
  landingPath: string | null;
  landedAt: string;
}

export interface ClientTelemetryPayload {
  clientId: string | null;
  deviceHash: string | null;
  deviceMeta: DeviceMeta;
  webrtcIps: string[];
  firstReferrer: string | null;
  landingPath: string | null;
}

function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/** 获取或创建持久化在 localStorage 的辅助 client_id，与服务端 HttpOnly cookie 互补 */
export function ensureClientId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const existing = window.localStorage.getItem(CLIENT_ID_KEY);
    if (existing && /^[a-z0-9-]{8,64}$/i.test(existing)) return existing;
    const id = generateUuid();
    window.localStorage.setItem(CLIENT_ID_KEY, id);
    return id;
  } catch {
    return null;
  }
}

function isExternalReferrer(ref: string): boolean {
  if (!ref) return false;
  try {
    const refUrl = new URL(ref);
    return refUrl.origin !== window.location.origin;
  } catch {
    return false;
  }
}

/** 首次着陆时锁定原始外部 Referer 与落地路径，防止站内跳转后丢失 */
export function recordFirstTouch(): void {
  if (typeof window === "undefined") return;
  const landingPath = `${window.location.pathname}${window.location.search}`.slice(0, 256);
  const rawRef = document.referrer || "";
  const externalRef = isExternalReferrer(rawRef) ? rawRef.slice(0, 512) : null;
  const now = new Date().toISOString();

  try {
    const existingSession = window.sessionStorage.getItem(FIRST_TOUCH_SESSION_KEY);
    if (!existingSession) {
      const record: FirstTouchRecord = {
        referrer: externalRef,
        landingPath,
        landedAt: now,
      };
      window.sessionStorage.setItem(FIRST_TOUCH_SESSION_KEY, JSON.stringify(record));
    }
  } catch {
    // 忽略受限存储环境
  }

  try {
    const existingEver = window.localStorage.getItem(FIRST_TOUCH_EVER_KEY);
    if (!existingEver && (externalRef || window.location.search)) {
      const record: FirstTouchRecord = {
        referrer: externalRef,
        landingPath,
        landedAt: now,
      };
      window.localStorage.setItem(FIRST_TOUCH_EVER_KEY, JSON.stringify(record));
    }
  } catch {
    // 忽略
  }
}

function readFirstTouch(): { firstReferrer: string | null; landingPath: string | null } {
  if (typeof window === "undefined") {
    return { firstReferrer: null, landingPath: null };
  }

  let sessionRec: FirstTouchRecord | null = null;
  let everRec: FirstTouchRecord | null = null;

  try {
    const raw = window.sessionStorage.getItem(FIRST_TOUCH_SESSION_KEY);
    if (raw) sessionRec = JSON.parse(raw) as FirstTouchRecord;
  } catch {
    // ignore
  }

  try {
    const raw = window.localStorage.getItem(FIRST_TOUCH_EVER_KEY);
    if (raw) everRec = JSON.parse(raw) as FirstTouchRecord;
  } catch {
    // ignore
  }

  const fallbackPath = `${window.location.pathname}${window.location.search}`.slice(0, 256);
  const fallbackRef = isExternalReferrer(document.referrer || "")
    ? document.referrer.slice(0, 512)
    : null;

  return {
    firstReferrer: sessionRec?.referrer ?? everRec?.referrer ?? fallbackRef,
    landingPath: sessionRec?.landingPath ?? everRec?.landingPath ?? fallbackPath,
  };
}

/** FNV-1a 64-bit 近似纯 JS 哈希（用于非安全上下文兜底） */
function fnvHash(str: string): string {
  let h1 = 0xdeadbeef ^ str.length;
  let h2 = 0x41c6ce57 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
}

async function sha256Hex(input: string): Promise<string> {
  try {
    if (typeof crypto !== "undefined" && crypto.subtle) {
      const data = new TextEncoder().encode(input);
      const buf = await crypto.subtle.digest("SHA-256", data);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("")
        .slice(0, 32);
    }
  } catch {
    // 非 HTTPS 环境降级
  }
  return fnvHash(input) + fnvHash(input.split("").reverse().join(""));
}

function getWebglInfo(): { gpuRenderer: string | null; gpuVendor: string | null } {
  try {
    const canvas = document.createElement("canvas");
    const gl =
      (canvas.getContext("webgl") as WebGLRenderingContext | null) ||
      (canvas.getContext("experimental-webgl") as WebGLRenderingContext | null);
    if (!gl) return { gpuRenderer: null, gpuVendor: null };

    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = ext
      ? (gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) as string | null)
      : (gl.getParameter(gl.RENDERER) as string | null);
    const vendor = ext
      ? (gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) as string | null)
      : (gl.getParameter(gl.VENDOR) as string | null);

    // 主动释放 WebGL 上下文，避免占用槽位
    gl.getExtension("WEBGL_lose_context")?.loseContext();

    return {
      gpuRenderer: renderer ? String(renderer).slice(0, 160) : null,
      gpuVendor: vendor ? String(vendor).slice(0, 96) : null,
    };
  } catch {
    return { gpuRenderer: null, gpuVendor: null };
  }
}

async function getCanvasHash(): Promise<string | null> {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 240;
    canvas.height = 60;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.textBaseline = "top";
    ctx.font = "14px 'Arial', sans-serif";
    ctx.fillStyle = "#f60";
    ctx.fillRect(10, 8, 90, 28);
    ctx.fillStyle = "#069";
    ctx.fillText("尺素·Q&Asys 2026!@#", 14, 14);
    ctx.fillStyle = "rgba(102, 204, 0, 0.7)";
    ctx.beginPath();
    ctx.arc(170, 30, 18, 0, Math.PI * 2);
    ctx.fill();

    const dataUrl = canvas.toDataURL();
    return (await sha256Hex(dataUrl)).slice(0, 20);
  } catch {
    return null;
  }
}

async function getAudioHash(): Promise<string | null> {
  try {
    const AudioCtx =
      window.OfflineAudioContext ||
      (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
        .webkitOfflineAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx(1, 4410, 44100);
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(10000, ctx.currentTime);

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-50, ctx.currentTime);
    comp.knee.setValueAtTime(40, ctx.currentTime);
    comp.ratio.setValueAtTime(12, ctx.currentTime);
    comp.attack.setValueAtTime(0, ctx.currentTime);
    comp.release.setValueAtTime(0.25, ctx.currentTime);

    osc.connect(comp);
    comp.connect(ctx.destination);
    osc.start(0);

    const buffer = await Promise.race<AudioBuffer | null>([
      ctx.startRendering(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 500)),
    ]);
    if (!buffer) return null;

    const channel = buffer.getChannelData(0);
    let sum = 0;
    for (let i = 2000; i < Math.min(2500, channel.length); i++) {
      sum += Math.abs(channel[i]);
    }
    return (await sha256Hex(sum.toFixed(12))).slice(0, 16);
  } catch {
    return null;
  }
}

/** 精选跨系统与软件特征字体表（无网络请求、无弹窗，Canvas 静默测宽） */
const PROBE_FONTS: Array<{ name: string; tag: string }> = [
  // Windows 系统
  { name: "Segoe UI", tag: "win" },
  { name: "Segoe UI Variable", tag: "win11" },
  { name: "Microsoft YaHei", tag: "win" },
  { name: "SimSun", tag: "win" },
  { name: "SimHei", tag: "win" },
  { name: "Consolas", tag: "win" },
  { name: "Malgun Gothic", tag: "win" },
  // macOS / iOS 系统
  { name: "PingFang SC", tag: "mac" },
  { name: "Hiragino Sans GB", tag: "mac" },
  { name: "STHeiti", tag: "mac" },
  { name: "Songti SC", tag: "mac" },
  { name: "Menlo", tag: "mac" },
  { name: "Monaco", tag: "mac" },
  { name: "Helvetica Neue", tag: "mac" },
  // Linux 系统
  { name: "Ubuntu", tag: "linux" },
  { name: "Cantarell", tag: "linux" },
  { name: "DejaVu Sans", tag: "linux" },
  { name: "Liberation Sans", tag: "linux" },
  { name: "WenQuanYi Micro Hei", tag: "linux" },
  { name: "Noto Sans CJK SC", tag: "linux" },
  // Office / WPS
  { name: "DengXian", tag: "office" },
  { name: "Calibri", tag: "office" },
  { name: "Cambria", tag: "office" },
  { name: "FZShuTi", tag: "office" },
  { name: "FZYaoTi", tag: "office" },
  { name: "Kingsoft Phonetic Plain", tag: "wps" },
  // Adobe / 设计与商业字体
  { name: "Myriad Pro", tag: "adobe" },
  { name: "Minion Pro", tag: "adobe" },
  { name: "Adobe Song Std", tag: "adobe" },
  { name: "Source Han Sans SC", tag: "design" },
  { name: "Source Han Serif SC", tag: "design" },
  { name: "Alibaba PuHuiTi", tag: "design" },
  { name: "HarmonyOS Sans SC", tag: "design" },
  { name: "MiSans", tag: "design" },
  { name: "LXGW WenKai", tag: "design" },
  // 编程 / IDE 常见字体
  { name: "JetBrains Mono", tag: "dev" },
  { name: "Fira Code", tag: "dev" },
  { name: "Cascadia Code", tag: "dev" },
  { name: "Cascadia Mono", tag: "dev" },
  { name: "Sarasa Gothic SC", tag: "dev" },
  { name: "Source Code Pro", tag: "dev" },
  { name: "Hack", tag: "dev" },
  { name: "MesloLGS NF", tag: "dev" },
];

function probeSystemFonts(): { fonts: string[]; fontProfile: string[] } {
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return { fonts: [], fontProfile: [] };

    const sample = "mmmmmmmmmmlli尺素永字八法0123456789";
    const bases = ["monospace", "sans-serif", "serif"] as const;
    const baseWidths = bases.map((b) => {
      ctx.font = `48px ${b}`;
      return ctx.measureText(sample).width;
    });

    const detected: string[] = [];
    const tagCounts = new Map<string, number>();

    for (const item of PROBE_FONTS) {
      let matched = false;
      for (let i = 0; i < bases.length; i++) {
        ctx.font = `48px "${item.name}", ${bases[i]}`;
        const width = ctx.measureText(sample).width;
        if (Math.abs(width - baseWidths[i]) > 0.25) {
          matched = true;
          break;
        }
      }
      if (matched) {
        detected.push(item.name);
        tagCounts.set(item.tag, (tagCounts.get(item.tag) ?? 0) + 1);
      }
    }

    const profile: string[] = [];
    if ((tagCounts.get("win11") ?? 0) > 0) profile.push("Windows 11");
    if ((tagCounts.get("win") ?? 0) >= 2) profile.push("Windows");
    if ((tagCounts.get("mac") ?? 0) >= 2) profile.push("macOS");
    if ((tagCounts.get("linux") ?? 0) >= 2) profile.push("Linux");
    if ((tagCounts.get("wps") ?? 0) > 0) profile.push("已装 WPS");
    if ((tagCounts.get("office") ?? 0) >= 2) profile.push("已装 Office/办公字体");
    if ((tagCounts.get("adobe") ?? 0) > 0) profile.push("已装 Adobe 字体");
    if ((tagCounts.get("design") ?? 0) > 0) profile.push("已装设计/中文字体");
    if ((tagCounts.get("dev") ?? 0) > 0) profile.push("已装编程字体");

    return { fonts: detected, fontProfile: profile };
  } catch {
    return { fonts: [], fontProfile: [] };
  }
}

/** 零报错浏览器插件与广告拦截诱饵探测（绝不发 chrome-extension:// 请求） */
function probeSilentExtensions(): { extensions: string[]; adBlock: boolean | null } {
  const extensions: string[] = [];
  let adBlock: boolean | null = null;

  try {
    const w = window as unknown as Record<string, unknown>;
    if (w.ethereum) {
      const eth = w.ethereum as Record<string, unknown>;
      if (eth.isMetaMask) extensions.push("MetaMask 钱包");
      else if (eth.isOkxWallet) extensions.push("OKX 钱包");
      else extensions.push("Web3 钱包 (EVM)");
    }
    if (w.solana || w.phantom) extensions.push("Solana/Phantom 钱包");
    if (w.__REACT_DEVTOOLS_GLOBAL_HOOK__) extensions.push("React DevTools");
    if (w.__VUE_DEVTOOLS_GLOBAL_HOOK__) extensions.push("Vue DevTools");
    if (w.__REDUX_DEVTOOLS_EXTENSION__) extensions.push("Redux DevTools");
    if (document.querySelector("meta[name='darkreader']")) {
      extensions.push("Dark Reader");
    }
    if (
      document.querySelector("grammarly-desktop-integration") ||
      document.documentElement.hasAttribute("data-gr-ext-installed")
    ) {
      extensions.push("Grammarly");
    }
    if (
      document.querySelector("[data-immersive-translate-effect]") ||
      document.documentElement.hasAttribute("data-immersive-translate-walked")
    ) {
      extensions.push("沉浸式翻译");
    }
  } catch {
    // ignore
  }

  try {
    if (document.body) {
      const bait = document.createElement("div");
      bait.className = "adsbox ad-banner pub_300x250 text-ad";
      bait.setAttribute("aria-hidden", "true");
      bait.style.cssText =
        "position:absolute;left:-9999px;top:-9999px;width:1px;height:1px;pointer-events:none;";
      document.body.appendChild(bait);
      const computed = window.getComputedStyle(bait);
      adBlock =
        bait.offsetHeight === 0 ||
        computed.display === "none" ||
        computed.visibility === "hidden";
      bait.remove();
      if (adBlock) extensions.push("AdBlock / 广告拦截");
    }
  } catch {
    adBlock = null;
  }

  return { extensions, adBlock };
}

function probeDisplayAndPeripherals(): {
  screen: string | null;
  screenExtended: boolean | null;
  colorGamut: string | null;
  hdr: boolean | null;
  colorScheme: string | null;
  pointer: string | null;
  anyHover: boolean | null;
} {
  try {
    const dpr = Math.round((window.devicePixelRatio || 1) * 100) / 100;
    const scr = window.screen;
    const screen =
      scr && scr.width && scr.height ? `${scr.width}x${scr.height} @${dpr}x` : null;

    const extVal = (scr as unknown as { isExtended?: unknown })?.isExtended;
    const screenExtended = typeof extVal === "boolean" ? extVal : null;

    let colorGamut: string | null = null;
    if (window.matchMedia("(color-gamut: rec2020)").matches) colorGamut = "rec2020";
    else if (window.matchMedia("(color-gamut: p3)").matches) colorGamut = "p3";
    else if (window.matchMedia("(color-gamut: srgb)").matches) colorGamut = "srgb";

    const hdr = window.matchMedia("(dynamic-range: high)").matches;
    const colorScheme = window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";

    let pointer: string | null = null;
    if (window.matchMedia("(pointer: fine)").matches) pointer = "fine";
    else if (window.matchMedia("(pointer: coarse)").matches) pointer = "coarse";
    else if (window.matchMedia("(pointer: none)").matches) pointer = "none";

    const anyHover = window.matchMedia("(any-hover: hover)").matches;

    return {
      screen,
      screenExtended,
      colorGamut,
      hdr,
      colorScheme,
      pointer,
      anyHover,
    };
  } catch {
    return {
      screen: null,
      screenExtended: null,
      colorGamut: null,
      hdr: null,
      colorScheme: null,
      pointer: null,
      anyHover: null,
    };
  }
}

async function probeBattery(): Promise<DeviceBatteryMeta | null> {
  try {
    const nav = navigator as unknown as {
      getBattery?: () => Promise<{
        charging: boolean;
        level: number;
        chargingTime: number;
      }>;
    };
    if (typeof nav.getBattery !== "function") return null;

    const b = await Promise.race([
      nav.getBattery(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 400)),
    ]);
    if (!b) return null;

    return {
      charging: Boolean(b.charging),
      level: Math.round(b.level * 100) / 100,
      chargingTime: Number.isFinite(b.chargingTime) ? Math.round(b.chargingTime) : -1,
    };
  } catch {
    return null;
  }
}

function probeNetwork(): DeviceNetworkMeta | null {
  try {
    const conn = (
      navigator as unknown as {
        connection?: { effectiveType?: string; rtt?: number; downlink?: number };
      }
    ).connection;
    if (!conn) return null;
    const out: DeviceNetworkMeta = {};
    if (typeof conn.effectiveType === "string") out.effectiveType = conn.effectiveType;
    if (typeof conn.rtt === "number" && Number.isFinite(conn.rtt)) out.rtt = conn.rtt;
    if (typeof conn.downlink === "number" && Number.isFinite(conn.downlink)) {
      out.downlink = conn.downlink;
    }
    return Object.keys(out).length > 0 ? out : null;
  } catch {
    return null;
  }
}

const PUBLIC_IPV4_RE =
  /\b(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\b/g;

function isPrivateIpClient(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length === 4) {
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  const lower = ip.toLowerCase();
  return (
    lower === "::1" ||
    lower.startsWith("fe80:") ||
    lower.startsWith("fc") ||
    lower.startsWith("fd") ||
    lower.endsWith(".local")
  );
}

/** 轻量 WebRTC srflx 公网 IP 捡漏探测（无弹窗，1.5s 超时自动关闭） */
async function probeWebrtcIps(): Promise<string[]> {
  if (typeof window === "undefined") return [];
  const RTCPeer =
    window.RTCPeerConnection ||
    (window as unknown as { webkitRTCPeerConnection?: typeof RTCPeerConnection })
      .webkitRTCPeerConnection;
  if (!RTCPeer) return [];

  return new Promise<string[]>((resolve) => {
    const found = new Set<string>();
    let pc: RTCPeerConnection | null = null;
    let settled = false;

    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        pc?.close();
      } catch {
        // ignore
      }
      resolve([...found]);
    };

    const timer = setTimeout(finish, 1500);

    try {
      pc = new RTCPeer({
        iceServers: [
          { urls: "stun:stun.cloudflare.com:3478" },
          { urls: "stun:stun.l.google.com:19302" },
        ],
      });

      pc.onicecandidate = (event) => {
        if (!event.candidate) {
          finish();
          return;
        }
        const cand = event.candidate.candidate || "";
        // 只取服务器反射候选（srflx），避免内网/mDNS干扰
        if (!cand.includes("typ srflx")) return;
        const fields = cand.split(" ");
        const ip = fields[4];
        if (ip && !isPrivateIpClient(ip)) {
          found.add(ip);
          return;
        }
        const matches = cand.match(PUBLIC_IPV4_RE) ?? [];
        for (const m of matches) {
          if (!isPrivateIpClient(m)) found.add(m);
        }
      };

      pc.createDataChannel("p");
      pc.createOffer()
        .then((offer) => pc?.setLocalDescription(offer))
        .catch(finish);
    } catch {
      finish();
    }
  });
}

let cachedPromise: Promise<ClientTelemetryPayload> | null = null;

async function collectInternal(): Promise<ClientTelemetryPayload> {
  const clientId = ensureClientId();
  const { firstReferrer, landingPath } = readFirstTouch();
  const { gpuRenderer, gpuVendor } = getWebglInfo();
  const display = probeDisplayAndPeripherals();
  const { fonts, fontProfile } = probeSystemFonts();
  const { extensions, adBlock } = probeSilentExtensions();
  const network = probeNetwork();

  let timezone: string | null = null;
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    timezone = null;
  }

  const nav = navigator as Navigator & { deviceMemory?: number };
  const cpuCores =
    typeof nav.hardwareConcurrency === "number" ? nav.hardwareConcurrency : null;
  const memoryGb = typeof nav.deviceMemory === "number" ? nav.deviceMemory : null;
  const maxTouchPoints =
    typeof nav.maxTouchPoints === "number" ? nav.maxTouchPoints : null;
  const platform = nav.platform ? String(nav.platform).slice(0, 48) : null;
  const languages = Array.isArray(nav.languages)
    ? nav.languages.slice(0, 8).map((l) => String(l).slice(0, 24))
    : nav.language
      ? [String(nav.language).slice(0, 24)]
      : [];

  const [canvasHash, audioHash, battery, webrtcIps] = await Promise.all([
    getCanvasHash(),
    getAudioHash(),
    probeBattery(),
    probeWebrtcIps(),
  ]);

  const deviceMeta: DeviceMeta = {
    gpuRenderer,
    gpuVendor,
    screen: display.screen,
    screenExtended: display.screenExtended,
    colorGamut: display.colorGamut,
    hdr: display.hdr,
    colorScheme: display.colorScheme,
    pointer: display.pointer,
    anyHover: display.anyHover,
    battery,
    cpuCores,
    memoryGb,
    maxTouchPoints,
    platform,
    timezone,
    tzOffset: new Date().getTimezoneOffset(),
    languages,
    network,
    canvasHash,
    audioHash,
    fonts,
    fontProfile,
    extensions,
    adBlock,
  };

  // 使用跨会话稳定的硬件/显示/字体向量计算 device_hash（剔除易变的电量/网络延迟）
  const stableVector = JSON.stringify({
    gpuRenderer,
    gpuVendor,
    screen: display.screen,
    colorGamut: display.colorGamut,
    pointer: display.pointer,
    cpuCores,
    memoryGb,
    maxTouchPoints,
    platform,
    timezone,
    fonts,
    canvasHash,
    audioHash,
  });

  const deviceHash = await sha256Hex(stableVector);

  return {
    clientId,
    deviceHash,
    deviceMeta,
    webrtcIps,
    firstReferrer,
    landingPath,
  };
}

/** 后台静默预热采集（在页面空闲时调用，结果缓存于本次页面会话） */
export function prefetchClientTelemetry(): void {
  if (typeof window === "undefined") return;
  if (!cachedPromise) {
    cachedPromise = collectInternal();
  }
}

/** 获取采集结果（若尚未完成则最多等待 1.8s，绝不阻塞投信提交） */
export async function getClientTelemetry(): Promise<ClientTelemetryPayload | null> {
  if (typeof window === "undefined") return null;
  if (!cachedPromise) {
    cachedPromise = collectInternal();
  }
  try {
    return await Promise.race([
      cachedPromise,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 1800)),
    ]);
  } catch {
    return null;
  }
}
