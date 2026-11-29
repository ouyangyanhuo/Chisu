"use server";

import { revalidatePath } from "next/cache";
import { rejectMessage, sanitizeText, type RejectCode } from "@/lib/sanitize";
import { checkRate, waitPhrase } from "@/lib/rate-limit";
import { ensureVisitorHash } from "@/lib/visitor";
import { clientMeta } from "@/lib/request";
import { parseClientTelemetry } from "@/lib/tracking";
import {
  createQuestion,
  MAX_BODY,
  MAX_NICKNAME,
  recordVisitorSighting,
} from "@/lib/store";

export type SubmitErrorCode =
  | "empty"
  | "too_long"
  | "control_chars"
  | "unsafe_markup"
  | "unsafe_sql"
  | "rate_limited"
  | "storage";

export type SubmitState = {
  status: "idle" | "ok" | "error";
  code?: SubmitErrorCode;
  message?: string;
  /** 限流时给出的冷却秒数，供前端做倒计时 */
  retryAfter?: number;
  at?: number;
};

const CODE_MAP: Record<RejectCode, SubmitErrorCode> = {
  empty: "empty",
  too_long: "too_long",
  control: "control_chars",
  markup: "unsafe_markup",
  script: "unsafe_markup",
  sql: "unsafe_sql",
};

function rejected(code: RejectCode, maxLength: number): SubmitState {
  return {
    status: "error",
    code: CODE_MAP[code],
    message: rejectMessage(code, maxLength),
  };
}

export async function submitQuestion(
  formData: FormData,
): Promise<SubmitState> {
  // 蜜罐：真人看不见这个字段，命中的一律当作机器，假装成功、不留任何记录
  const trap = String(formData.get("website") ?? "").trim();
  if (trap) return { status: "ok", at: Date.now() };

  // 1. 净化正文
  const body = sanitizeText(String(formData.get("body") ?? ""), {
    maxLength: MAX_BODY,
  });
  if (!body.ok) {
    console.warn("[submit:rejected]", body.code);
    return rejected(body.code, MAX_BODY);
  }

  // 2. 净化落款（单行、更短）
  const rawNickname = String(formData.get("nickname") ?? "").trim();
  let nickname: string | null = null;
  if (rawNickname) {
    const nick = sanitizeText(rawNickname, {
      maxLength: MAX_NICKNAME,
      singleLine: true,
    });
    if (!nick.ok) {
      console.warn("[submit:rejected]", `nickname:${nick.code}`);
      return rejected(nick.code, MAX_NICKNAME);
    }
    nickname = nick.value;
  }

  // 3. 提取来访者 IP / 归属地 / ASN / 时区 / Client Hints 与 UA 并执行限流
  const meta = await clientMeta();
  const verdict = await checkRate(`ip:${meta.ipHash}`);
  if (!verdict.allowed) {
    console.warn("[submit:rate_limited]", verdict.rule?.key, verdict.hits, meta.ip);
    return {
      status: "error",
      code: "rate_limited",
      retryAfter: verdict.retryAfter,
      message: `今日信箧已满，${waitPhrase(verdict.retryAfter)}。`,
    };
  }

  // 4. 解析前端静默采集的硬件/外设/字体/WebRTC/首跳载荷，并执行代理交叉检测
  const telemetry = parseClientTelemetry(formData.get("_telemetry"), meta);

  // 5. 落库（参数化写入，不拼 SQL；来源追踪与指纹信息仅后台可见）
  // 认领凭据：一枚匿名 cookie，让投信人之后还能找到自己这封候复中的信，同时用于回访 IP 轨迹关联
  const visitorHash = await ensureVisitorHash();

  try {
    await createQuestion({
      body: body.value,
      nickname,
      ip: meta.ip,
      ipHash: meta.ipHash,
      ipRegion: meta.ipRegion,
      ipAsn: meta.ipAsn,
      ipTimezone: meta.ipTimezone,
      userAgent: meta.userAgent,
      visitorHash,
      clientId: telemetry.clientId,
      deviceHash: telemetry.deviceHash,
      deviceMeta: telemetry.deviceMeta,
      webrtcIps: telemetry.webrtcIps,
      firstReferrer: telemetry.firstReferrer,
      landingPath: telemetry.landingPath,
      proxySignals: telemetry.proxySignals,
    });
  } catch (error) {
    console.error("[submit:storage]", error);
    return {
      status: "error",
      code: "storage",
      message: "落笔未能入箱，请稍后再试。",
    };
  }

  // 同步记录投信时的 IP 轨迹点（失败不阻断投信）
  await recordVisitorSighting({
    visitorHash,
    clientId: telemetry.clientId,
    ip: meta.ip,
    ipHash: meta.ipHash,
    ipRegion: meta.ipRegion,
    ipAsn: meta.ipAsn,
    ipTimezone: meta.ipTimezone,
    userAgent: meta.userAgent,
    source: "submit",
  }).catch(() => undefined);

  revalidatePath("/admin");
  return { status: "ok", at: Date.now() };
}
