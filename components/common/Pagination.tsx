"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  totalCount: number;
  limit: number;
  onPageChange: (page: number) => void;
  /** Plural noun for the count line: "leads", "users"... */
  itemLabel: string;
  /** Extra text after the count, e.g. " (filtered by search)". */
  note?: string;
  disabled?: boolean;
  /** Card frame (default) or a plain row, for use inside an existing card. */
  framed?: boolean;
  className?: string;
}

// Page buttons are size "icon-sm" (32px) with a 6px gap.
const PAGE_BUTTON = 32;
const GAP = 6;
const MAX_PAGES = 9;

/**
 * List pagination kept as one group on a single row. It measures the room it has and shows as many
 * page numbers as fit (fewer on phones, more on tablets and desktops, up to nine), so it fills
 * the width without wrapping. With a single page it is only the count line.
 */
export function Pagination({
  currentPage,
  totalPages,
  totalCount,
  limit,
  onPageChange,
  itemLabel,
  note,
  disabled,
  framed = true,
  className,
}: PaginationProps) {
  const controlsRef = useRef<HTMLDivElement>(null);
  const prevRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const [slots, setSlots] = useState(5);

  useLayoutEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    const measure = () => {
      // Room for First/Last is always kept, so showing them never pushes the row past its width.
      const prevNext = (prevRef.current?.offsetWidth ?? PAGE_BUTTON) + (nextRef.current?.offsetWidth ?? PAGE_BUTTON);
      const fixed = prevNext + PAGE_BUTTON * 2 + GAP * 4;
      const room = controls.clientWidth - fixed;
      const fit = Math.floor((room + GAP) / (PAGE_BUTTON + GAP));
      setSlots(Math.max(1, Math.min(MAX_PAGES, fit)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(controls);
    return () => observer.disconnect();
  }, [totalPages]);

  if (totalCount <= 0) return null;

  const from = (currentPage - 1) * limit + 1;
  const to = Math.min(currentPage * limit, totalCount);
  const summary = (
    <p className="shrink-0 text-center text-sm text-muted-foreground sm:text-left">
      Showing <span className="tabular-nums text-foreground-light">{from}–{to}</span> of{" "}
      <span className="tabular-nums text-foreground-light">{totalCount}</span> {itemLabel}
      {note}
    </p>
  );

  if (totalPages <= 1) {
    return <div className={cn(framed ? "px-1" : "", className)}>{summary}</div>;
  }

  // Window of `slots` pages around the current one, slid to stay inside 1..totalPages,
  // so the full count is shown on the first and last pages too.
  const size = Math.min(slots, totalPages);
  const start = Math.min(Math.max(1, currentPage - Math.floor((size - 1) / 2)), totalPages - size + 1);
  const pageNums = Array.from({ length: size }, (_, i) => start + i);
  const hasPrev = currentPage > 1;
  const hasNext = currentPage < totalPages;
  const showEnds = totalPages > size;
  const go = (page: number) => {
    if (!disabled && page >= 1 && page <= totalPages && page !== currentPage) onPageChange(page);
  };

  return (
    <nav
      aria-label="Pagination"
      className={cn(
        "flex flex-col items-center gap-3 sm:flex-row sm:justify-between",
        framed && "rounded-lg border bg-card p-3 sm:p-4",
        className
      )}
    >
      {summary}

      {/* Takes the remaining width (all of it on phones) and is measured to decide how many pages fit. */}
      <div
        ref={controlsRef}
        className="flex w-full min-w-0 items-center justify-center gap-1.5 overflow-hidden sm:flex-1 sm:justify-end"
      >
        <div className="flex shrink-0 items-center gap-1.5">
          {showEnds && (
            <Button
              variant="outline"
              size="icon-sm"
              onClick={() => go(1)}
              disabled={disabled || !hasPrev}
              aria-label="First page"
              title="First page"
            >
              <ChevronsLeft className="h-4 w-4" />
            </Button>
          )}
          <Button
            ref={prevRef}
            variant="outline"
            size="sm"
            onClick={() => go(currentPage - 1)}
            disabled={disabled || !hasPrev}
            aria-label="Previous page"
            className="w-8 px-0 md:w-auto md:px-2.5"
          >
            <ChevronLeft className="h-4 w-4" />
            <span className="hidden md:inline">Previous</span>
          </Button>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {pageNums.map((n) => {
            const active = n === currentPage;
            return (
              <Button
                key={n}
                variant={active ? "default" : "outline"}
                size="icon-sm"
                onClick={() => go(n)}
                disabled={disabled && !active}
                aria-label={`Page ${n}`}
                aria-current={active ? "page" : undefined}
                className="tabular-nums"
              >
                {n}
              </Button>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            ref={nextRef}
            variant="outline"
            size="sm"
            onClick={() => go(currentPage + 1)}
            disabled={disabled || !hasNext}
            aria-label="Next page"
            className="w-8 px-0 md:w-auto md:px-2.5"
          >
            <span className="hidden md:inline">Next</span>
            <ChevronRight className="h-4 w-4" />
          </Button>
          {showEnds && (
            <Button
              variant="outline"
              size="icon-sm"
              onClick={() => go(totalPages)}
              disabled={disabled || !hasNext}
              aria-label="Last page"
              title="Last page"
            >
              <ChevronsRight className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
    </nav>
  );
}
