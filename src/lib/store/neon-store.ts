import { neon } from "@neondatabase/serverless";
import { MAX_ANSWER } from "@/lib/types";
import type {
  AdminQuestion,
  DeviceMeta,
  NewQuestion,
  NewVisitorSighting,
  ProxySignal,
  Question,
  QuestionStatus,
  SightingSource,
  Stats,
  VisitorSighting,
} from "@/lib/types";

type Row = {
  id: string;
  body: string;
  nickname: string | null;
  status: string;
  answer: string | null;
  answered_at: string | Date | null;
  created_at: string | Date;
};

type AdminRow = Row & {
  ip_address?: string | null;
  ip_hash?: string | null;
  ip_region?: string | null;
  ip_asn?: string | null;
  ip_timezone?: string | null;
  user_agent?: string | null;
  visitor_hash?: string | null;
  client_id?: string | null;
  device_hash?: string | null;
  device_meta?: unknown;
  webrtc_ips?: unknown;
  first_referrer?: string | null;
  landing_path?: string | null;
  proxy_signals?: unknown;
};

type SightingRow = {
  id: string;
  visitor_hash: string;
  client_id: string | null;
  ip_address: string;
  ip_hash: string;
  ip_region: string | null;
  ip_asn: string | null;
  ip_timezone: string | null;
  user_agent: string | null;
  source: string;
  seen_at: string | Date;
};

let cached: ReturnType<typeof neon> | null = null;

function db() {
  if (!cached) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not configured");
    cached = neon(url);
  }
  return cached;
}

function iso(value: string | Date | null): string | null {
  if (!value) return null;
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function parseJsonField<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return value as T;
}

function map(row: Row): Question {
  return {
    id: row.id,
    body: row.body,
    nickname: row.nickname,
    status: row.status as QuestionStatus,
    answer: row.answer,
    answeredAt: iso(row.answered_at),
    createdAt: iso(row.created_at) ?? new Date().toISOString(),
  };
}

function mapAdmin(row: AdminRow): AdminQuestion {
  const webrtc = parseJsonField<unknown>(row.webrtc_ips, []);
  const signals = parseJsonField<unknown>(row.proxy_signals, []);
  const deviceMeta = parseJsonField<DeviceMeta | null>(row.device_meta, null);

  return {
    ...map(row),
    ip: row.ip_address ?? null,
    ipHash: row.ip_hash ?? null,
    ipRegion: row.ip_region ?? null,
    ipAsn: row.ip_asn ?? null,
    ipTimezone: row.ip_timezone ?? null,
    userAgent: row.user_agent ?? null,
    visitorHash: row.visitor_hash ?? null,
    clientId: row.client_id ?? null,
    deviceHash: row.device_hash ?? null,
    deviceMeta:
      deviceMeta && typeof deviceMeta === "object" && !Array.isArray(deviceMeta)
        ? deviceMeta
        : null,
    webrtcIps: Array.isArray(webrtc)
      ? webrtc.filter((v): v is string => typeof v === "string")
      : [],
    firstReferrer: row.first_referrer ?? null,
    landingPath: row.landing_path ?? null,
    proxySignals: Array.isArray(signals) ? (signals as ProxySignal[]) : [],
  };
}

function mapSighting(row: SightingRow): VisitorSighting {
  return {
    id: row.id,
    visitorHash: row.visitor_hash,
    clientId: row.client_id ?? null,
    ip: row.ip_address,
    ipHash: row.ip_hash,
    ipRegion: row.ip_region ?? null,
    ipAsn: row.ip_asn ?? null,
    ipTimezone: row.ip_timezone ?? null,
    userAgent: row.user_agent ?? null,
    source: row.source === "submit" ? "submit" : ("visit" as SightingSource),
    seenAt: iso(row.seen_at) ?? new Date().toISOString(),
  };
}

export async function listPublished(limit = 50): Promise<Question[]> {
  const rows = (await db()`
    select id, body, nickname, status, answer, answered_at, created_at
    from questions
    where status = 'published'
    order by created_at desc
    limit ${limit}
  `) as unknown as Row[];
  return rows.map(map);
}

/** 只放行合法 UUID；畸形 id 直接当作「查无此笺」，不打到 Postgres 的 uuid 解析上 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getQuestion(id: string): Promise<Question | null> {
  if (!UUID.test(id)) return null;

  const rows = (await db()`
    select id, body, nickname, status, answer, answered_at, created_at
    from questions
    where id = ${id}
    limit 1
  `) as unknown as Row[];
  return rows.length ? map(rows[0]) : null;
}

export async function listAll(): Promise<AdminQuestion[]> {
  try {
    const rows = (await db()`
      select
        id, body, nickname, status, answer, answered_at, created_at,
        ip_address, ip_hash, ip_region, ip_asn, ip_timezone, user_agent,
        visitor_hash, client_id, device_hash, device_meta,
        webrtc_ips, first_referrer, landing_path, proxy_signals
      from questions
      order by created_at desc
      limit 200
    `) as unknown as AdminRow[];
    return rows.map(mapAdmin);
  } catch (error) {
    // 兼容尚未执行新追踪列迁移的旧库，逐级降级，确保后台依旧可正常访问
    const msg = String(error);
    const missingExtended =
      msg.includes("device_hash") ||
      msg.includes("device_meta") ||
      msg.includes("client_id") ||
      msg.includes("webrtc_ips") ||
      msg.includes("ip_asn") ||
      msg.includes("ip_timezone") ||
      msg.includes("first_referrer") ||
      msg.includes("landing_path") ||
      msg.includes("proxy_signals");

    if (missingExtended) {
      console.warn("[store] extended tracking columns missing, fallback listAll");
      try {
        const rows = (await db()`
          select
            id, body, nickname, status, answer, answered_at, created_at,
            ip_address, ip_hash, ip_region, user_agent, visitor_hash
          from questions
          order by created_at desc
          limit 200
        `) as unknown as AdminRow[];
        return rows.map(mapAdmin);
      } catch {
        // 进一步降级到最老表结构
      }
    }

    if (
      !missingExtended &&
      !msg.includes("ip_address") &&
      !msg.includes("ip_region") &&
      !msg.includes("user_agent") &&
      !msg.includes("visitor_hash")
    ) {
      throw error;
    }

    console.warn("[store] IP tracking columns missing, fallback basic listAll");
    const rows = (await db()`
      select id, body, nickname, status, answer, answered_at, created_at, ip_hash
      from questions
      order by created_at desc
      limit 200
    `) as unknown as AdminRow[];
    return rows.map(mapAdmin);
  }
}

export interface RateCounterEntry {
  key: string;
  windowSeconds: number;
}

export interface RateCounterReading {
  key: string;
  hits: number;
  windowStart: number;
}

let lastSweep = 0;

/**
 * 清过期窗口。用「每小时最多一次」的进程内节流，而不是按概率触发——
 * 低流量站点上 2% 概率可能一整天都轮不到一次，表会悄悄长胖。
 */
async function sweepRateCounters(): Promise<void> {
  const now = Date.now();
  if (now - lastSweep < 60 * 60 * 1000) return;
  lastSweep = now;
  try {
    await db()`delete from rate_counters where window_start < now() - interval '2 days'`;
  } catch {
    lastSweep = 0; // 失败就下次再试
  }
}

/**
 * 一次往返记两条（分钟窗 + 小时窗）。
 * 固定窗口的起点交给数据库算，避免多实例之间时钟漂移。
 */
export async function hitRateCounters(
  entries: [RateCounterEntry, RateCounterEntry],
): Promise<RateCounterReading[]> {
  const [a, b] = entries;
  const rows = (await db()`
    insert into rate_counters (key, window_start, hits)
    values
      (
        ${a.key},
        to_timestamp(
          (floor(extract(epoch from now()) / ${a.windowSeconds}) * ${a.windowSeconds})::double precision
        ),
        1
      ),
      (
        ${b.key},
        to_timestamp(
          (floor(extract(epoch from now()) / ${b.windowSeconds}) * ${b.windowSeconds})::double precision
        ),
        1
      )
    on conflict (key, window_start)
      do update set hits = rate_counters.hits + 1
    returning key, hits,
      extract(epoch from window_start)::int as window_start
  `) as unknown as Array<{ key: string; hits: number; window_start: number }>;

  void sweepRateCounters();

  return rows.map((row) => ({
    key: row.key,
    hits: row.hits,
    windowStart: row.window_start,
  }));
}

/**
 * 固定窗口计数器：单条 upsert 完成「读—加一—写」，
 * 由 Postgres 的行锁保证并发原子，多实例共享同一个窗口。
 * 返回本窗口已计次数与窗口起点（epoch 秒）。
 */
export async function hitRateCounter(
  key: string,
  windowSeconds: number,
): Promise<{ hits: number; windowStart: number }> {
  const rows = (await db()`
    insert into rate_counters (key, window_start, hits)
    values (
      ${key},
      to_timestamp(
        (floor(extract(epoch from now()) / ${windowSeconds}) * ${windowSeconds})::double precision
      ),
      1
    )
    on conflict (key, window_start)
      do update set hits = rate_counters.hits + 1
    returning hits,
      extract(epoch from window_start)::int as window_start
  `) as unknown as Array<{ hits: number; window_start: number }>;

  void sweepRateCounters();

  return {
    hits: rows[0]?.hits ?? 1,
    windowStart: rows[0]?.window_start ?? Math.floor(Date.now() / 1000),
  };
}

export async function createQuestion(input: NewQuestion): Promise<Question> {
  const deviceMetaJson = input.deviceMeta ? JSON.stringify(input.deviceMeta) : null;
  const webrtcJson =
    input.webrtcIps && input.webrtcIps.length > 0
      ? JSON.stringify(input.webrtcIps)
      : null;
  const proxyJson =
    input.proxySignals && input.proxySignals.length > 0
      ? JSON.stringify(input.proxySignals)
      : null;

  try {
    const rows = (await db()`
      insert into questions (
        body, nickname, status, ip_hash, visitor_hash,
        ip_address, ip_region, ip_asn, ip_timezone, user_agent,
        client_id, device_hash, device_meta,
        webrtc_ips, first_referrer, landing_path, proxy_signals
      )
      values (
        ${input.body}, ${input.nickname}, 'pending', ${input.ipHash}, ${input.visitorHash},
        ${input.ip}, ${input.ipRegion}, ${input.ipAsn ?? null}, ${input.ipTimezone ?? null}, ${input.userAgent},
        ${input.clientId ?? null}, ${input.deviceHash ?? null}, ${deviceMetaJson}::jsonb,
        ${webrtcJson}::jsonb, ${input.firstReferrer ?? null}, ${input.landingPath ?? null}, ${proxyJson}::jsonb
      )
      returning id, body, nickname, status, answer, answered_at, created_at
    `) as unknown as Row[];
    return map(rows[0]);
  } catch (error) {
    const msg = String(error);
    const missingColumn =
      msg.includes("device_hash") ||
      msg.includes("device_meta") ||
      msg.includes("client_id") ||
      msg.includes("webrtc_ips") ||
      msg.includes("ip_asn") ||
      msg.includes("ip_timezone") ||
      msg.includes("first_referrer") ||
      msg.includes("landing_path") ||
      msg.includes("proxy_signals") ||
      msg.includes("ip_address") ||
      msg.includes("ip_region") ||
      msg.includes("user_agent") ||
      msg.includes("visitor_hash");
    if (!missingColumn) throw error;

    console.warn("[store] optional columns missing, fallback insert:", msg);
    try {
      const rows = (await db()`
        insert into questions (
          body, nickname, status, ip_hash, visitor_hash,
          ip_address, ip_region, user_agent
        )
        values (
          ${input.body}, ${input.nickname}, 'pending', ${input.ipHash}, ${input.visitorHash},
          ${input.ip}, ${input.ipRegion}, ${input.userAgent}
        )
        returning id, body, nickname, status, answer, answered_at, created_at
      `) as unknown as Row[];
      return map(rows[0]);
    } catch (midError) {
      const midMsg = String(midError);
      if (
        !midMsg.includes("ip_address") &&
        !midMsg.includes("ip_region") &&
        !midMsg.includes("user_agent") &&
        !midMsg.includes("visitor_hash")
      ) {
        throw midError;
      }
      try {
        const rows = (await db()`
          insert into questions (body, nickname, status, ip_hash, visitor_hash)
          values (
            ${input.body}, ${input.nickname}, 'pending', ${input.ipHash}, ${input.visitorHash}
          )
          returning id, body, nickname, status, answer, answered_at, created_at
        `) as unknown as Row[];
        return map(rows[0]);
      } catch (innerError) {
        if (!String(innerError).includes("visitor_hash")) throw innerError;
        const rows = (await db()`
          insert into questions (body, nickname, status, ip_hash)
          values (${input.body}, ${input.nickname}, 'pending', ${input.ipHash})
          returning id, body, nickname, status, answer, answered_at, created_at
        `) as unknown as Row[];
        return map(rows[0]);
      }
    }
  }
}

/**
 * 记录访客轨迹（投信 / 回访 /api/mine）。
 * 对回访（visit）按「同一 visitor_hash + ip_address 30 分钟内」自动去重，避免高频刷新撑爆表；
 * 一旦换了 IP 会立刻落库。
 */
export async function recordVisitorSighting(
  input: NewVisitorSighting,
): Promise<void> {
  if (!input.visitorHash || !input.ip || input.ip === "unknown") return;

  try {
    if (input.source === "visit") {
      await db()`
        insert into visitor_sightings (
          visitor_hash, client_id, ip_address, ip_hash,
          ip_region, ip_asn, ip_timezone, user_agent, source
        )
        select
          ${input.visitorHash}, ${input.clientId ?? null}, ${input.ip}, ${input.ipHash},
          ${input.ipRegion}, ${input.ipAsn}, ${input.ipTimezone}, ${input.userAgent}, 'visit'
        where not exists (
          select 1 from visitor_sightings
          where visitor_hash = ${input.visitorHash}
            and ip_address = ${input.ip}
            and source = 'visit'
            and seen_at > now() - interval '30 minutes'
        )
      `;
      return;
    }

    await db()`
      insert into visitor_sightings (
        visitor_hash, client_id, ip_address, ip_hash,
        ip_region, ip_asn, ip_timezone, user_agent, source
      )
      values (
        ${input.visitorHash}, ${input.clientId ?? null}, ${input.ip}, ${input.ipHash},
        ${input.ipRegion}, ${input.ipAsn}, ${input.ipTimezone}, ${input.userAgent}, 'submit'
      )
    `;
  } catch (error) {
    // 尚未建表时静默跳过，不影响投信或 /api/mine
    if (String(error).includes("visitor_sightings")) return;
    console.warn("[store] recordVisitorSighting failed:", error);
  }
}

export async function listVisitorSightings(
  limit = 1000,
): Promise<VisitorSighting[]> {
  try {
    const rows = (await db()`
      select
        id, visitor_hash, client_id, ip_address, ip_hash,
        ip_region, ip_asn, ip_timezone, user_agent, source, seen_at
      from visitor_sightings
      order by seen_at desc
      limit ${limit}
    `) as unknown as SightingRow[];
    return rows.map(mapSighting);
  } catch (error) {
    if (String(error).includes("visitor_sightings")) return [];
    throw error;
  }
}

/** 某人投过的全部来信（含未审的候复稿），供「我的去信」 */
export async function listByVisitor(visitorHash: string): Promise<Question[]> {
  try {
    const rows = (await db()`
      select id, body, nickname, status, answer, answered_at, created_at
      from questions
      where visitor_hash = ${visitorHash}
        and status <> 'hidden'
      order by created_at desc
      limit 50
    `) as unknown as Row[];
    return rows.map(map);
  } catch (error) {
    if (String(error).includes("visitor_hash")) return [];
    throw error;
  }
}

/** 这封候复中的信是否由本人投出 */
export async function isQuestionOwner(
  id: string,
  visitorHash: string,
): Promise<boolean> {
  if (!UUID.test(id)) return false;
  try {
    const rows = (await db()`
      select 1 from questions
      where id = ${id} and visitor_hash = ${visitorHash} and status = 'pending'
      limit 1
    `) as unknown as unknown[];
    return rows.length > 0;
  } catch (error) {
    if (String(error).includes("visitor_hash")) return false;
    throw error;
  }
}

export async function setStatus(
  id: string,
  status: QuestionStatus,
): Promise<void> {
  await db()`update questions set status = ${status} where id = ${id}`;
}

export async function publishAnswer(id: string, answer: string): Promise<void> {
  // 数据库层有 check 约束，这里再截断一次，避免约束未加上时写入超长正文
  const clipped = answer.slice(0, MAX_ANSWER);
  await db()`
    update questions
    set answer = ${clipped}, status = 'published', answered_at = now()
    where id = ${id}
  `;
}

export async function getStats(): Promise<Stats> {
  const rows = (await db()`
    select
      count(*) filter (where status = 'published')::int as published,
      count(*) filter (where status = 'published' and answer is not null)::int as answered,
      count(*) filter (where status = 'pending')::int as pending
    from questions
  `) as unknown as Stats[];
  return rows[0] ?? { published: 0, answered: 0, pending: 0 };
}
