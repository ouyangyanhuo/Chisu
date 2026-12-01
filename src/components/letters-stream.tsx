"use client";

import { ChevronLeft, ChevronRight, RefreshCw, Search } from "lucide-react";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Question } from "@/lib/types";
import { Letter } from "./letter";
import { RandomLetterModal } from "./random-letter-modal";

interface LettersStreamProps {
  initialLetters: Question[];
  total: number;
}

const PAGE_SIZE = 10;

type PageItem = number | "ellipsis-left" | "ellipsis-right";

function buildPageItems(current: number, totalPages: number): PageItem[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const items: PageItem[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);

  if (start > 2) {
    items.push(start === 3 ? 2 : "ellipsis-left");
  }
  for (let p = start; p <= end; p++) {
    items.push(p);
  }
  if (end < totalPages - 1) {
    items.push(end === totalPages - 2 ? totalPages - 1 : "ellipsis-right");
  }
  items.push(totalPages);
  return items;
}

export function LettersStream({ initialLetters, total }: LettersStreamProps) {
  const [filter, setFilter] = useState<"all" | "answered" | "waiting">("all");
  const [keyword, setKeyword] = useState("");
  const deferredKeyword = useDeferredValue(keyword);
  const [randomModalOpen, setRandomModalOpen] = useState(false);
  const [page, setPage] = useState(1);

  // 自己投出、尚未过审的那几封。服务端读 cookie 会把整页变成动态渲染，
  // 所以改为挂载后单独取一次，只为本人把这几封钉在最上方。
  const [mine, setMine] = useState<Question[]>([]);

  const anchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let alive = true;

    const load = () => {
      fetch("/api/mine", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : { pending: [] }))
        .then((data: { pending?: Question[] }) => {
          if (!alive) return;
          const next = data.pending ?? [];
          setMine((prev) => {
            if (
              prev.length === next.length &&
              prev.every((item, idx) => item.id === next[idx]?.id)
            ) {
              return prev;
            }
            return next;
          });
        })
        .catch(() => undefined);
    };

    // 首页是静态的，这个请求是它唯一的服务端往返。
    // 等信箱快滚到眼前再打，首屏就不必为一个可能要很久以后才看的东西等一次函数。
    const anchor = anchorRef.current;
    let io: IntersectionObserver | null = null;

    if (anchor && "IntersectionObserver" in window) {
      io = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            load();
            io?.disconnect();
          }
        },
        { rootMargin: "200px 0px" },
      );
      io.observe(anchor);
    } else {
      load();
    }

    // 刚投完一封信时立刻取回来，不必刷新页面
    window.addEventListener("qasys-mine-refresh", load);

    return () => {
      alive = false;
      io?.disconnect();
      window.removeEventListener("qasys-mine-refresh", load);
    };
  }, []);

  // 保证无论经过何种筛选与搜索，每封信的序号（如 NO.042）始终真实恒定
  const letterNumberMap = useMemo(() => {
    const map = new Map<string, number>();
    initialLetters.forEach((letter, index) => {
      map.set(letter.id, total - index);
    });
    return map;
  }, [initialLetters, total]);

  const filteredLetters = useMemo(() => {
    // 候复中的私函永远排在最前，且只出现在「全部」与「候复」两栏
    const pinned = filter === "answered" ? [] : mine;
    let result = pinned.length > 0 ? [...pinned, ...initialLetters] : initialLetters;

    if (filter === "answered") {
      result = result.filter((l) => Boolean(l.answer));
    } else if (filter === "waiting") {
      result = result.filter((l) => !l.answer);
    }

    const q = deferredKeyword.toLowerCase().trim();
    if (q) {
      result = result.filter(
        (l) =>
          l.body.toLowerCase().includes(q) ||
          (l.nickname && l.nickname.toLowerCase().includes(q)) ||
          (l.answer && l.answer.toLowerCase().includes(q)),
      );
    }

    return result;
  }, [initialLetters, mine, filter, deferredKeyword]);

  // 换一栏或更改检索词时回到首页，免得停留在空页码
  useEffect(() => {
    setPage(1);
  }, [filter, deferredKeyword]);

  const totalPages = Math.max(1, Math.ceil(filteredLetters.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const visibleLetters = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredLetters.slice(start, start + PAGE_SIZE);
  }, [filteredLetters, safePage]);

  const pageItems = useMemo(
    () => buildPageItems(safePage, totalPages),
    [safePage, totalPages],
  );

  const goToPage = useCallback(
    (next: number) => {
      const target = Math.min(totalPages, Math.max(1, next));
      if (target === safePage) return;
      setPage(target);
      const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      const section = document.getElementById("letters") ?? anchorRef.current;
      section?.scrollIntoView({
        behavior: reduceMotion ? "auto" : "smooth",
        block: "start",
      });
    },
    [safePage, totalPages],
  );

  const answeredCount = useMemo(
    () => initialLetters.filter((l) => Boolean(l.answer)).length,
    [initialLetters],
  );
  const waitingCount = useMemo(
    () => initialLetters.filter((l) => !l.answer).length + mine.length,
    [initialLetters, mine.length],
  );
  const totalCount = initialLetters.length + mine.length;

  return (
    <div ref={anchorRef} className="space-y-8">
      {/* 顶部交互过滤器与搜索栏 */}
      <div className="flex flex-col gap-4 border-b border-rule/70 pb-5 md:flex-row md:items-center md:justify-between">
        {/* 标签切换栏 */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`group relative rounded-xs px-3.5 py-1.5 font-hei text-[12px] tracking-wider transition-colors duration-200 ${
              filter === "all"
                ? "bg-seal/10 font-medium text-seal shadow-2xs"
                : "text-ink-faint hover:bg-paper-deep/30 hover:text-ink"
            }`}
          >
            全部来鸿 ({totalCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter("answered")}
            className={`group relative rounded-xs px-3.5 py-1.5 font-hei text-[12px] tracking-wider transition-colors duration-200 ${
              filter === "answered"
                ? "bg-seal/10 font-medium text-seal shadow-2xs"
                : "text-ink-faint hover:bg-paper-deep/30 hover:text-ink"
            }`}
          >
            已 复 ({answeredCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter("waiting")}
            className={`group relative rounded-xs px-3.5 py-1.5 font-hei text-[12px] tracking-wider transition-colors duration-200 ${
              filter === "waiting"
                ? "bg-seal/10 font-medium text-seal shadow-2xs"
                : "text-ink-faint hover:bg-paper-deep/30 hover:text-ink"
            }`}
          >
            候 复 ({waitingCount})
          </button>
        </div>

        {/* 搜索框与随机抽取按钮 */}
        <div className="flex items-center gap-3">
          <div className="relative flex-1 md:w-56">
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="寻笺，或寻一个名字…"
              className="w-full border-b border-rule bg-transparent py-1.5 pl-6 pr-6 font-kai text-[12.5px] text-ink outline-none transition-colors placeholder:text-ink-faint/50 focus:border-seal/70"
            />
            <Search className="pointer-events-none absolute left-0.5 top-2 h-3.5 w-3.5 text-ink-faint/60" />
            {keyword && (
              <button
                type="button"
                onClick={() => setKeyword("")}
                className="absolute right-0 top-1.5 font-mono text-[13px] text-ink-faint hover:text-seal"
                title="拭去"
              >
                ×
              </button>
            )}
          </div>

          {/* 随机翻信按钮 */}
          <button
            type="button"
            onClick={() => setRandomModalOpen(true)}
            title="信手拈来一封"
            className="flex items-center gap-1.5 whitespace-nowrap border border-seal/40 bg-seal/[0.04] px-3.5 py-1.5 font-hei text-[11px] tracking-wider text-seal shadow-2xs transition-colors duration-200 hover:bg-seal/[0.1] active:scale-95"
          >
            <RefreshCw className="h-3 w-3" />
            <span>随手一拈</span>
          </button>
        </div>
      </div>

      {/* 信件列表展示 */}
      {visibleLetters.length === 0 ? (
        <div className="border border-dashed border-rule/80 px-6 py-16 text-center">
          <p className="font-kai text-[15px] leading-relaxed text-ink-faint">
            {keyword ? "未得相应之笺。" : "此栏尚无来函。"}
          </p>
          {keyword && (
            <button
              type="button"
              onClick={() => setKeyword("")}
              className="mt-3 font-hei text-[11px] tracking-wider text-seal underline underline-offset-4 hover:text-seal-deep"
            >
              重新寻过
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-12">
          {visibleLetters.map((q, i) => (
            <Letter
              key={q.id}
              q={q}
              number={letterNumberMap.get(q.id) ?? 0}
              index={i}
            />
          ))}

          {/* 典雅分页栏 */}
          {totalPages > 1 && (
            <nav
              aria-label="信笺翻页"
              className="flex flex-col items-center gap-4 border-t border-rule/70 pt-8"
            >
              <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-center sm:gap-3">
                <button
                  type="button"
                  onClick={() => goToPage(safePage - 1)}
                  disabled={safePage <= 1}
                  className="inline-flex items-center gap-1 border border-rule bg-paper-soft px-3.5 py-2 font-hei text-[11.5px] tracking-[0.18em] text-ink-soft transition-colors duration-200 hover:border-seal/50 hover:text-seal disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-rule disabled:hover:text-ink-soft"
                >
                  <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.8} />
                  <span>上一页</span>
                </button>

                {/* 桌面端页码按钮 */}
                <div className="hidden items-center gap-1.5 sm:flex">
                  {pageItems.map((item) =>
                    typeof item === "number" ? (
                      <button
                        key={item}
                        type="button"
                        onClick={() => goToPage(item)}
                        aria-current={item === safePage ? "page" : undefined}
                        className={`min-w-9 border px-2.5 py-2 font-mono text-[12px] transition-colors duration-200 ${
                          item === safePage
                            ? "border-seal/55 bg-seal/10 font-medium text-seal shadow-2xs"
                            : "border-transparent text-ink-faint hover:border-rule hover:bg-paper-soft hover:text-ink"
                        }`}
                      >
                        {item}
                      </button>
                    ) : (
                      <span
                        key={item}
                        aria-hidden="true"
                        className="px-1.5 font-mono text-[12px] text-ink-faint/60 select-none"
                      >
                        …
                      </span>
                    ),
                  )}
                </div>

                {/* 移动端页码简示 */}
                <span className="font-mono text-[12px] tracking-[0.12em] text-ink-faint sm:hidden">
                  <strong className="font-medium text-seal">{safePage}</strong> /{" "}
                  {totalPages}
                </span>

                <button
                  type="button"
                  onClick={() => goToPage(safePage + 1)}
                  disabled={safePage >= totalPages}
                  className="inline-flex items-center gap-1 border border-rule bg-paper-soft px-3.5 py-2 font-hei text-[11.5px] tracking-[0.18em] text-ink-soft transition-colors duration-200 hover:border-seal/50 hover:text-seal disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-rule disabled:hover:text-ink-soft"
                >
                  <span>下一页</span>
                  <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.8} />
                </button>
              </div>

              <p className="font-kai text-[12px] tracking-[0.16em] text-ink-faint">
                第 {safePage} 页 · 共 {totalPages} 页 · 凡 {filteredLetters.length} 函
              </p>
            </nav>
          )}
        </div>
      )}

      {/* 偶遇随机弹窗 */}
      <RandomLetterModal
        letters={initialLetters}
        isOpen={randomModalOpen}
        onClose={() => setRandomModalOpen(false)}
      />
    </div>
  );
}
