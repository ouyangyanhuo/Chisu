"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronDown, ChevronUp, ShieldAlert } from "lucide-react";
import { formatStamp, toCn } from "@/lib/format";
import type { AdminQuestion } from "@/lib/types";
import type { ClusterIpEntry, VisitorCluster } from "@/lib/tracking";

interface AdminTracePanelProps {
  letter: AdminQuestion;
  cluster: VisitorCluster;
}

function shortenHost(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, "");
  } catch {
    return url.slice(0, 40);
  }
}

function shortenGpu(renderer: string): string {
  const angleMatch = renderer.match(/ANGLE\s*\([^,]+,\s*([^,()]+)/i);
  if (angleMatch?.[1]) return angleMatch[1].trim();
  return renderer.length > 42 ? `${renderer.slice(0, 42)}…` : renderer;
}

function describeBattery(
  b: NonNullable<NonNullable<AdminQuestion["deviceMeta"]>["battery"]>,
): string {
  const pct = `${Math.round(b.level * 100)}%`;
  if (b.charging && b.level >= 0.99 && b.chargingTime === 0) {
    return `满电插电 (${pct} · 疑似台式/工位机)`;
  }
  return b.charging ? `充电中 ${pct}` : `电池供电 ${pct}`;
}

function describePointer(pointer: string | null | undefined, anyHover: boolean | null | undefined): string | null {
  if (!pointer) return null;
  if (pointer === "fine") return anyHover ? "精细鼠标" : "精细指针";
  if (pointer === "coarse") return anyHover ? "触控 + 悬停" : "纯触控";
  return pointer;
}

function sourceBadge(entry: ClusterIpEntry): { text: string; cls: string } {
  if (entry.source === "webrtc") {
    return {
      text: "WebRTC泄露",
      cls: "border border-seal/60 bg-seal/10 text-seal font-medium",
    };
  }
  if (entry.source === "visit") {
    return {
      text: "回访",
      cls: "border border-pine/50 bg-pine/10 text-pine",
    };
  }
  return {
    text: "投函",
    cls: "border border-rule text-ink-faint",
  };
}

export function AdminTracePanel({ letter, cluster }: AdminTracePanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [showAllFonts, setShowAllFonts] = useState(false);

  const meta = letter.deviceMeta;
  const hasExtendedData = Boolean(
    meta ||
      letter.visitorHash ||
      letter.clientId ||
      letter.deviceHash ||
      letter.firstReferrer ||
      letter.landingPath ||
      letter.webrtcIps.length > 0 ||
      cluster.ipTimeline.length > 1,
  );

  // 找出与本次投信 IP 不同的候选直连/回访/WebRTC IP
  const alternateDirectIps = cluster.ipTimeline.filter(
    (entry) =>
      entry.ip !== letter.ip &&
      (entry.source === "webrtc" || (entry.source === "visit" && !entry.isProxySuspect)),
  );

  const hasWarning =
    letter.proxySignals.length > 0 ||
    alternateDirectIps.length > 0 ||
    cluster.hasReturnVisitNewIp;

  const hardwareQuickTags: string[] = [];
  if (meta?.gpuRenderer) hardwareQuickTags.push(shortenGpu(meta.gpuRenderer));
  if (meta?.screenExtended === true) hardwareQuickTags.push("多屏");
  if (meta?.colorGamut === "p3" || meta?.colorGamut === "rec2020") {
    hardwareQuickTags.push(meta.colorGamut.toUpperCase());
  }
  if (meta?.hdr === true) hardwareQuickTags.push("HDR");

  return (
    <div className="mt-4 space-y-2">
      {/* 异常预警条：仅在命中代理/伪装信号、WebRTC 泄露或回访捕获新 IP 时出现 */}
      {hasWarning && (
        <div className="border border-seal/45 bg-seal/[0.06] px-3.5 py-2.5 text-[11.5px] text-seal">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <span className="inline-flex items-center gap-1 font-song font-medium tracking-[0.1em]">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              {letter.proxySignals.length > 0 ? "疑似代理 / 环境异常" : "捕获跨 IP 轨迹"}
            </span>
            {letter.proxySignals.map((sig) => (
              <span
                key={`${sig.code}-${sig.label}`}
                title={sig.detail}
                className={`px-1.5 py-0.5 font-hei text-[10.5px] ${
                  sig.severity === "high"
                    ? "border border-seal/60 bg-seal/10 text-seal"
                    : "border border-seal/35 bg-paper-soft/70 text-seal/90"
                }`}
              >
                {sig.label}
              </span>
            ))}
          </div>

          {letter.proxySignals.length > 0 && (
            <ul className="mt-1.5 space-y-0.5 font-mono text-[10.5px] text-seal/85">
              {letter.proxySignals.map((sig) => (
                <li key={`detail-${sig.code}-${sig.detail}`}>· {sig.detail}</li>
              ))}
            </ul>
          )}

          {alternateDirectIps.length > 0 && (
            <div className="mt-2 border-t border-seal/25 pt-1.5 font-mono text-[11px] text-seal">
              <span className="font-song font-medium">↳ 关联捕获其他直连/泄露 IP：</span>
              {alternateDirectIps.map((entry, idx) => (
                <span key={`${entry.ip}-${entry.source}`} className="inline-flex items-center gap-1">
                  {idx > 0 && <span className="mx-1 opacity-50">、</span>}
                  <span className="select-all font-semibold underline decoration-seal/40 underline-offset-2">
                    {entry.ip}
                  </span>
                  <span className="text-[10px] opacity-85">
                    ({entry.source === "webrtc" ? "WebRTC泄露" : "回访直连"}
                    {entry.ipRegion ? ` · ${entry.ipRegion}` : ""})
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 第一层：默认常驻摘要栏 */}
      <div className="border border-rule/75 bg-paper-deep/35 px-3.5 py-2.5 font-mono text-[11.5px] text-ink-faint">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {/* 来址 IP + 地区 + ASN */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="font-song text-[11.5px] tracking-[0.12em] text-ink-faint/85"
              title="HTTP 来访 IP"
            >
              来址
            </span>
            {letter.ip ? (
              <span className="select-all font-medium text-ink">{letter.ip}</span>
            ) : (
              <span className="font-kai text-ink-faint/75">旧笺未录</span>
            )}
            {letter.ipRegion && (
              <span className="text-ink-soft" title="归属之地">
                · {letter.ipRegion}
              </span>
            )}
            {letter.ipAsn && (
              <span className="border border-rule/80 px-1 text-[10px] text-ink-faint">
                {letter.ipAsn}
              </span>
            )}
          </div>

          {/* 右侧操作：按来客簇筛选 + 展开卷宗 */}
          <div className="ml-auto flex items-center gap-3">
            <Link
              href={`/admin?tab=all&cluster=${encodeURIComponent(cluster.clusterId)}`}
              className={`font-song text-[11.5px] tracking-[0.1em] underline underline-offset-4 transition-colors ${
                cluster.letterCount > 1 || cluster.distinctIps.length > 1
                  ? "font-medium text-seal hover:text-seal-deep"
                  : "text-ink-faint hover:text-seal"
              }`}
            >
              {cluster.letterCount > 1 || cluster.distinctIps.length > 1
                ? `同客 · 共${toCn(cluster.letterCount)}通 / ${cluster.distinctIps.length} IP →`
                : "溯此来客 →"}
            </Link>

            {hasExtendedData && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex items-center gap-1 border border-rule bg-paper-soft/70 px-2 py-0.5 font-song text-[11px] tracking-[0.1em] text-ink-soft transition-colors hover:border-seal/50 hover:text-seal"
              >
                <span>{expanded ? "收起卷宗" : "展开卷宗"}</span>
                {expanded ? (
                  <ChevronUp className="h-3 w-3" />
                ) : (
                  <ChevronDown className="h-3 w-3" />
                )}
              </button>
            )}
          </div>
        </div>

        {/* 摘要第二行：访客标识 / 终端指纹 / 硬件快览 / 首跳来源 */}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-rule/45 pt-1.5 text-[10.5px]">
          {letter.visitorHash && (
            <span title={`Cookie 访客哈希：${letter.visitorHash}`}>
              <span className="font-song">访客</span> #{letter.visitorHash.slice(0, 8)}
            </span>
          )}
          {letter.deviceHash && (
            <span title={`硬件/字体设备指纹：${letter.deviceHash}`}>
              <span className="font-song">终端</span> #{letter.deviceHash.slice(0, 8)}
            </span>
          )}
          {!letter.visitorHash && !letter.deviceHash && letter.ipHash && (
            <span title={`来址印记：${letter.ipHash}`}>
              <span className="font-song">印记</span> #{letter.ipHash.slice(0, 10)}
            </span>
          )}
          {hardwareQuickTags.length > 0 && (
            <span className="truncate text-ink-soft" title={meta?.gpuRenderer ?? undefined}>
              <span className="font-song text-ink-faint">设备</span>{" "}
              {hardwareQuickTags.join(" · ")}
            </span>
          )}
          {(letter.firstReferrer || letter.landingPath) && (
            <span
              className="truncate text-ink-soft"
              title={`${letter.firstReferrer ?? "直接访问"} → ${letter.landingPath ?? "/"}`}
            >
              <span className="font-song text-ink-faint">来路</span>{" "}
              {letter.firstReferrer ? shortenHost(letter.firstReferrer) : "直访"}
              {letter.landingPath ? ` → ${letter.landingPath}` : ""}
            </span>
          )}
        </div>

        {/* 老数据无扩展信息时，仍保留单行 UA 展示 */}
        {!expanded && letter.userAgent && (
          <p
            className="mt-1.5 truncate border-t border-rule/45 pt-1.5 text-[10.5px] opacity-75"
            title={letter.userAgent}
          >
            <span className="font-song">器识：</span>
            {letter.userAgent}
          </p>
        )}

        {/* 第二层：展开后的 4 个结构化取证区块 */}
        {expanded && (
          <div className="mt-3 space-y-3 border-t border-rule pt-3 text-[11px] text-ink-soft">
            {/* ① 此来客 IP 轨迹时间轴 */}
            <section className="border border-rule/70 bg-paper-soft/70 p-2.5">
              <div className="flex items-center justify-between gap-2 border-b border-rule/50 pb-1.5">
                <h3 className="font-song text-[11.5px] font-medium tracking-[0.12em] text-ink">
                  一、此来客 IP 轨迹（共 {cluster.distinctIps.length} 个不同 IP）
                </h3>
                <span className="font-hei text-[10px] text-ink-faint">
                  合并投函 / 回访 / WebRTC 探测
                </span>
              </div>

              {cluster.ipTimeline.length === 0 ? (
                <p className="mt-2 font-kai text-ink-faint">暂无 IP 轨迹记录。</p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {cluster.ipTimeline.map((entry) => {
                    const badge = sourceBadge(entry);
                    return (
                      <li
                        key={`${entry.ip}-${entry.source}`}
                        className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10.5px]"
                      >
                        <span className="text-ink-faint">
                          {formatStamp(entry.lastSeenAt)}
                        </span>
                        <span className="select-all font-medium text-ink">
                          {entry.ip}
                        </span>
                        {entry.ipRegion && (
                          <span className="text-ink-soft">{entry.ipRegion}</span>
                        )}
                        {entry.ipAsn && (
                          <span className="text-ink-faint">{entry.ipAsn}</span>
                        )}
                        <span className={`px-1 py-px font-hei text-[9.5px] ${badge.cls}`}>
                          {badge.text}
                        </span>
                        <span
                          className={`px-1 py-px font-hei text-[9.5px] ${
                            entry.isProxySuspect
                              ? "border border-seal/45 text-seal"
                              : "border border-pine/40 text-pine"
                          }`}
                        >
                          {entry.isProxySuspect ? "疑似代理" : "直连"}
                        </span>
                        {entry.count > 1 && (
                          <span className="text-ink-faint">×{entry.count}</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* ② 关联依据与身份凭据 */}
            <section className="border border-rule/70 bg-paper-soft/70 p-2.5">
              <h3 className="border-b border-rule/50 pb-1.5 font-song text-[11.5px] font-medium tracking-[0.12em] text-ink">
                二、关联依据与身份凭据
              </h3>
              <div className="mt-2 grid gap-x-4 gap-y-1 text-[10.5px] sm:grid-cols-2">
                <div>
                  <span className="font-song text-ink-faint">Cookie 访客：</span>
                  <span className="select-all">
                    {letter.visitorHash ?? "未记录"}
                  </span>
                </div>
                <div>
                  <span className="font-song text-ink-faint">LocalStorage：</span>
                  <span className="select-all">
                    {letter.clientId ?? "未记录"}
                  </span>
                </div>
                <div>
                  <span className="font-song text-ink-faint">设备指纹：</span>
                  <span className="select-all">
                    {letter.deviceHash ?? "未记录"}
                  </span>
                </div>
                <div>
                  <span className="font-song text-ink-faint">来址印记：</span>
                  <span className="select-all">{letter.ipHash ?? "未记录"}</span>
                </div>
              </div>

              {(cluster.matchReasons.length > 0 || cluster.weakSharedIpCount > 0) && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-rule/45 pt-1.5 text-[10px]">
                  {cluster.matchReasons.map((r) => (
                    <span
                      key={r}
                      className="border border-pine/45 bg-pine/[0.06] px-1.5 py-0.5 font-hei text-pine"
                    >
                      强关联：{r}
                    </span>
                  ))}
                  {cluster.weakSharedIpCount > 0 && (
                    <span className="border border-rule px-1.5 py-0.5 font-hei text-ink-faint">
                      另有 {cluster.weakSharedIpCount} 通仅共享 IP（注意校园/公司共享网络可能）
                    </span>
                  )}
                </div>
              )}
            </section>

            {/* ③ 硬件、屏幕与外设画像 */}
            {meta && (
              <section className="border border-rule/70 bg-paper-soft/70 p-2.5">
                <h3 className="border-b border-rule/50 pb-1.5 font-song text-[11.5px] font-medium tracking-[0.12em] text-ink">
                  三、硬件、屏幕与外设画像
                </h3>
                <div className="mt-2 grid gap-x-4 gap-y-1.5 text-[10.5px] sm:grid-cols-2">
                  {meta.gpuRenderer && (
                    <div className="sm:col-span-2">
                      <span className="font-song text-ink-faint">显卡渲染器：</span>
                      <span className="break-all text-ink">{meta.gpuRenderer}</span>
                      {meta.gpuVendor && (
                        <span className="text-ink-faint"> ({meta.gpuVendor})</span>
                      )}
                    </div>
                  )}
                  {meta.screen && (
                    <div>
                      <span className="font-song text-ink-faint">屏幕参数：</span>
                      <span>{meta.screen}</span>
                      {meta.screenExtended === true && (
                        <span className="ml-1.5 border border-seal/45 px-1 text-[9.5px] text-seal">
                          外接多屏
                        </span>
                      )}
                      {meta.screenExtended === false && (
                        <span className="ml-1.5 text-ink-faint">· 单屏</span>
                      )}
                    </div>
                  )}
                  {(meta.colorGamut || meta.hdr !== null || meta.colorScheme) && (
                    <div>
                      <span className="font-song text-ink-faint">显示特性：</span>
                      <span>
                        {[
                          meta.colorGamut ? `${meta.colorGamut.toUpperCase()} 色域` : null,
                          meta.hdr === true ? "HDR" : null,
                          meta.colorScheme === "dark"
                            ? "深色模式"
                            : meta.colorScheme === "light"
                              ? "浅色模式"
                              : null,
                        ]
                          .filter(Boolean)
                          .join(" · ") || "—"}
                      </span>
                    </div>
                  )}
                  {(meta.pointer || meta.maxTouchPoints !== null) && (
                    <div>
                      <span className="font-song text-ink-faint">交互形态：</span>
                      <span>
                        {[
                          describePointer(meta.pointer, meta.anyHover),
                          typeof meta.maxTouchPoints === "number"
                            ? `触点 ${meta.maxTouchPoints}`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </div>
                  )}
                  {meta.battery && (
                    <div>
                      <span className="font-song text-ink-faint">供电状态：</span>
                      <span>{describeBattery(meta.battery)}</span>
                    </div>
                  )}
                  {(meta.cpuCores || meta.memoryGb || meta.platform) && (
                    <div>
                      <span className="font-song text-ink-faint">算力与平台：</span>
                      <span>
                        {[
                          meta.platform,
                          meta.cpuCores ? `${meta.cpuCores} 核` : null,
                          meta.memoryGb ? `${meta.memoryGb}GB 内存` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </div>
                  )}
                  {(meta.timezone || (meta.languages && meta.languages.length > 0)) && (
                    <div>
                      <span className="font-song text-ink-faint">时区与语言：</span>
                      <span>
                        {[
                          meta.timezone,
                          meta.languages?.length ? meta.languages.slice(0, 3).join(", ") : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </div>
                  )}
                  {meta.network && (
                    <div>
                      <span className="font-song text-ink-faint">网络概况：</span>
                      <span>
                        {[
                          meta.network.effectiveType,
                          meta.network.rtt !== undefined ? `RTT ${meta.network.rtt}ms` : null,
                          meta.network.downlink !== undefined
                            ? `${meta.network.downlink}Mbps`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </div>
                  )}
                  {(meta.canvasHash || meta.audioHash) && (
                    <div>
                      <span className="font-song text-ink-faint">媒体摘要：</span>
                      <span>
                        {[
                          meta.canvasHash ? `Canvas:${meta.canvasHash.slice(0, 10)}` : null,
                          meta.audioHash ? `Audio:${meta.audioHash.slice(0, 10)}` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* ④ 字体软件画像、插件痕迹与来路 */}
            <section className="border border-rule/70 bg-paper-soft/70 p-2.5">
              <h3 className="border-b border-rule/50 pb-1.5 font-song text-[11.5px] font-medium tracking-[0.12em] text-ink">
                四、字体软件画像、插件痕迹与来路
              </h3>

              <div className="mt-2 space-y-2 text-[10.5px]">
                {/* 字体推断画像 */}
                {meta && (meta.fontProfile?.length || meta.fonts?.length) ? (
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-song text-ink-faint">字体推断：</span>
                      {meta.fontProfile?.map((tag) => (
                        <span
                          key={tag}
                          className="border border-rule bg-paper px-1.5 py-0.5 font-hei text-[10px] text-ink"
                        >
                          {tag}
                        </span>
                      ))}
                      {meta.fonts && meta.fonts.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowAllFonts((v) => !v)}
                          className="font-song text-[10px] text-ink-faint underline underline-offset-2 hover:text-seal"
                        >
                          {showAllFonts
                            ? "收起字体明细"
                            : `查看命中的 ${meta.fonts.length} 款字体`}
                        </button>
                      )}
                    </div>
                    {showAllFonts && meta.fonts && (
                      <p className="mt-1.5 border border-dashed border-rule/70 bg-paper/50 p-1.5 leading-relaxed text-ink-faint">
                        {meta.fonts.join(" · ")}
                      </p>
                    )}
                  </div>
                ) : null}

                {/* 插件痕迹 */}
                {meta && (meta.extensions?.length || meta.adBlock !== null) && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-song text-ink-faint">插件痕迹：</span>
                    {meta.extensions && meta.extensions.length > 0 ? (
                      meta.extensions.map((ext) => (
                        <span
                          key={ext}
                          className="border border-rule bg-paper px-1.5 py-0.5 font-hei text-[10px] text-ink-soft"
                        >
                          {ext}
                        </span>
                      ))
                    ) : (
                      <span className="text-ink-faint">未检出明显注入扩展</span>
                    )}
                  </div>
                )}

                {/* 首跳来路与请求头 */}
                <div className="space-y-1 border-t border-rule/45 pt-1.5">
                  <div>
                    <span className="font-song text-ink-faint">首跳 Referer：</span>
                    <span className="break-all">
                      {letter.firstReferrer ?? "直接访问 / 来源被应用抹除"}
                    </span>
                  </div>
                  <div>
                    <span className="font-song text-ink-faint">首次落地页：</span>
                    <span className="break-all">{letter.landingPath ?? "—"}</span>
                  </div>
                  {(meta?.secChUaPlatform || meta?.secChUa || meta?.acceptLanguage) && (
                    <div>
                      <span className="font-song text-ink-faint">Client Hints：</span>
                      <span className="break-all text-ink-faint">
                        {[
                          meta.secChUaPlatform,
                          meta.secChUaMobile === "?1" ? "Mobile" : null,
                          meta.secChUa,
                          meta.acceptLanguage ? `Lang: ${meta.acceptLanguage}` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </div>
                  )}
                  {letter.userAgent && (
                    <div>
                      <span className="font-song text-ink-faint">完整 UA：</span>
                      <span className="break-all text-ink-faint">{letter.userAgent}</span>
                    </div>
                  )}
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
