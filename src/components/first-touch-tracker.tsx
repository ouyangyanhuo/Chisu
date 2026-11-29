"use client";

import { useEffect } from "react";
import { ensureClientId, recordFirstTouch } from "@/lib/client-telemetry";

/** 挂在根布局的空渲染组件：在访客着陆任意页面时锁定首次外部 Referer 与落地路径 */
export function FirstTouchTracker() {
  useEffect(() => {
    recordFirstTouch();
    ensureClientId();
  }, []);

  return null;
}
