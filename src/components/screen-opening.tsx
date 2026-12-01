"use client";

import type { CSSProperties } from "react";
import { useEffect, useRef, useState } from "react";
import { Seal } from "./stamp-badge";

type Phase = "closed" | "opening" | "gone";
type Side = "l" | "r";

declare global {
  interface Window {
    __chisu_screen_played?: boolean;
  }
}

/** 至少显示加载一秒：让画心与加载过程舒缓呈现，不闪烁 */
const MIN_SHOW_MS = 1000;
/** 迟迟等不到 load 也得开，别让开屏成了门闩 */
const MAX_WAIT_MS = 2500;
/** 印章盖下后在纸上静置留白的时间：盖上去以后等一小段时间再开屏 */
const STAMP_HOLD_MS = 1000;
/** 桌面八扇次第折屏与两侧滑出（880ms + 680ms = 1560ms）彻底走完后再摘节点 */
const OPEN_MS = 1650;
/** 窄屏六扇次第折屏与两侧滑出（540ms + 680ms = 1220ms）彻底走完后再摘节点 */
const OPEN_MS_MOBILE = 1320;
/** 减弱动态时只留一次淡出 */
const STILL_MS = 420;

/** 每翼四扇，合起来八曲 */
const PER_WING = 4;
/** 立着时的折角，相对上一扇；一正一反才是屏风 */
const TILT = [0, 1.8, -3.6, 3.6];
/** 收拢时的风琴折角，一正一反咬合折叠（留 2° 夹角余量避免相邻扇尖 Z-fighting 互穿） */
const FOLD = [0, 78, -156, 156];

/** 一次整页加载只开一回；客户端转场回到首页不再拦人 */
let played = false;

export function ScreenOpening() {
  const [phase, setPhase] = useState<Phase>(() => {
    if (played) return "gone";
    // 客户端转场进来时页面上还没有这层屏风；只有首屏的 SSR 才带着它
    if (
      typeof document !== "undefined" &&
      !document.querySelector("[data-screen-root]")
    ) {
      played = true;
      return "gone";
    }
    return "closed";
  });

  // 加载就绪后，印章盖下（覆盖加载动画）
  const [stamped, setStamped] = useState(false);

  const actionRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (played) return;

    const doc = document.documentElement;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const still = reduce.matches;
    const startedAt = performance.now();

    let alive = true;
    let ready = false;
    let stampedLocal = false;
    let opening = false;
    let openTimer = 0;
    let stampTimer = 0;
    let endTimer = 0;
    let maxTimer = 0;
    let fontFallbackTimer = 0;

    // 开屏期间禁止滚轮、触控拖拽与方向/翻页键滚动页面
    const preventScroll = (e: Event) => {
      e.preventDefault();
    };

    const lock = () => {
      doc.setAttribute("data-screen", "on");
      window.addEventListener("wheel", preventScroll, { passive: false });
      window.addEventListener("touchmove", preventScroll, { passive: false });
    };
    const unlock = () => {
      doc.removeAttribute("data-screen");
      window.removeEventListener("wheel", preventScroll);
      window.removeEventListener("touchmove", preventScroll);
      window.removeEventListener("keydown", onKey);
    };

    const doOpen = () => {
      if (opening) return;
      opening = true;
      played = true;
      if (typeof window !== "undefined") {
        window.__chisu_screen_played = true;
      }
      window.clearTimeout(openTimer);
      window.clearTimeout(stampTimer);
      window.clearTimeout(maxTimer);
      doc.setAttribute("data-screen", "opening");
      window.dispatchEvent(new CustomEvent("qasys-screen-opening"));
      setPhase("opening");
      const isNarrow = window.matchMedia("(max-width: 640px)").matches;
      const openDuration = still
        ? STILL_MS
        : isNarrow
          ? OPEN_MS_MOBILE
          : OPEN_MS;
      endTimer = window.setTimeout(() => {
        unlock();
        window.dispatchEvent(new CustomEvent("qasys-screen-done"));
        setPhase("gone");
      }, openDuration);
    };

    const doStamp = () => {
      if (stampedLocal || opening) return;
      stampedLocal = true;
      setStamped(true);
      // 盖章后稳稳驻留，让用户看清印章落纸，再行开屏
      openTimer = window.setTimeout(doOpen, still ? 160 : STAMP_HOLD_MS);
    };

    const maybeStamp = () => {
      if (!ready || stampedLocal || opening) return;
      const elapsed = performance.now() - startedAt;
      const left = MIN_SHOW_MS - elapsed;
      if (left > 0) {
        stampTimer = window.setTimeout(doStamp, left);
      } else {
        doStamp();
      }
    };

    const markReady = () => {
      if (!alive || ready) return;
      ready = true;
      maybeStamp();
    };

    // 用户主动点击或按键：若未盖印则立即盖印并随之开屏；若已盖印则直接开屏
    const handleAction = () => {
      if (!stampedLocal) {
        window.clearTimeout(stampTimer);
        doStamp();
      } else if (!opening) {
        window.clearTimeout(openTimer);
        doOpen();
      }
    };
    actionRef.current = handleAction;

    maxTimer = window.setTimeout(markReady, MAX_WAIT_MS);

    // 关键资源就绪判定：屏风画心大图 与 核心字体子集必须就位
    let imgReady = false;
    let fontsReady = false;

    const checkBothReady = () => {
      if (imgReady && fontsReady) {
        markReady();
      }
    };

    const isNight = doc.getAttribute("data-theme") === "night";
    const img = new Image();
    img.src = isNight ? "/screen/byobu-night.webp" : "/screen/byobu-day.webp";
    const markImgReady = () => {
      if (typeof img.decode === "function") {
        img
          .decode()
          .catch(() => undefined)
          .finally(() => {
            imgReady = true;
            checkBothReady();
          });
      } else {
        imgReady = true;
        checkBothReady();
      }
    };
    if (img.complete) {
      markImgReady();
    } else {
      img.onload = markImgReady;
      img.onerror = () => {
        imgReady = true;
        checkBothReady();
      };
    }

    const fonts = document.fonts;
    if (!fonts || fonts.status === "loaded") {
      fontsReady = true;
    } else {
      fonts.ready
        .then(() => {
          fontsReady = true;
          checkBothReady();
        })
        .catch(() => {
          fontsReady = true;
          checkBothReady();
        });
      // 字体兜底，至多等 700ms
      fontFallbackTimer = window.setTimeout(() => {
        fontsReady = true;
        checkBothReady();
      }, 700);
    }

    checkBothReady();

    // 点击或按键可直接开屏，不必干等
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " " || e.key === "Escape") {
        e.preventDefault();
        handleAction();
      } else if (
        e.key === "ArrowDown" ||
        e.key === "ArrowUp" ||
        e.key === "PageDown" ||
        e.key === "PageUp" ||
        e.key === "Home" ||
        e.key === "End"
      ) {
        e.preventDefault();
      }
    };

    lock();
    window.addEventListener("keydown", onKey);

    return () => {
      alive = false;
      window.clearTimeout(openTimer);
      window.clearTimeout(stampTimer);
      window.clearTimeout(endTimer);
      window.clearTimeout(maxTimer);
      window.clearTimeout(fontFallbackTimer);
      unlock();
    };
  }, []);

  if (phase === "gone") return null;

  return (
    <>
      {/* 极速同步脚本：确保首帧解析时 html 即具备 data-screen="on"，防止正文动画提早空跑 */}
      <script
        dangerouslySetInnerHTML={{
          __html: `if(!window.__chisu_screen_played){document.documentElement.setAttribute('data-screen','on');}`,
        }}
      />
      <div
        data-screen-root=""
        className="screen-open"
        data-phase={phase}
        aria-hidden="true"
        onClick={() => actionRef.current()}
      >
        <span className="so-glow" />
      <div className="screen-open__stage">
        <Wing side="l" />
        <Wing side="r" />
      </div>

      <div className="so-label">
        <span className="so-title">尺素</span>
        <span className="so-sub">不必具名</span>

        {/* 印章/加载槽位：先显加载，就绪后以“启”字朱印覆之 */}
        <div className="so-slot">
          <div
            className={`so-load ${stamped ? "so-load--covered" : ""}`}
            aria-label="展卷中"
          >
            <div className="so-spinner" aria-hidden="true">
              <span className="so-spinner__dot" />
            </div>
            <div className="so-track">
              <span className="so-fill" />
            </div>
            <span className="so-load-text">展卷中</span>
          </div>

          {stamped && (
            <span className="so-stamp-wrap stamp-press">
              <Seal text="启" size="2.25rem" tilt={-3} />
            </span>
          )}
        </div>
      </div>
    </div>
    </>
  );
}

/**
 * 一翼四扇，扇扇相衔：子扇长在父扇的铰链上，父扇一转，后面的都跟着走。
 * 画心在 CSS 里（八扇共裁一张公版屏风图）。
 */
function Wing({ side }: { side: Side }) {
  // 右翼自右向左编号，画心的切片号正好倒过来
  const slices = side === "l" ? [0, 1, 2, 3] : [7, 6, 5, 4];
  return (
    <div className={`so-wing so-wing--${side}`}>
      <Leaf side={side} slices={slices} index={0} />
    </div>
  );
}

function Leaf({
  side,
  slices,
  index,
}: {
  side: Side;
  slices: number[];
  index: number;
}) {
  const last = index === slices.length - 1;
  return (
    <div
      className="so-leaf"
      data-root={index === 0 ? "" : undefined}
      data-last={last ? "" : undefined}
      style={
        {
          // 八扇的切片；窄屏改六扇后按 --slicen 重新裁
          "--slice": slices[index],
          "--slicen": side === "l" ? index : 5 - index,
          "--i": index,
          "--rel": `${TILT[index]}deg`,
          "--fold": `${FOLD[index]}deg`,
        } as CSSProperties
      }
    >
      <div className="so-face" />
      <div className="so-verso" />
      {!last && <Leaf side={side} slices={slices} index={index + 1} />}
    </div>
  );
}
