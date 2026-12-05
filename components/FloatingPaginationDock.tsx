'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Layers,
  X,
} from 'lucide-react';

export const PAGE_SIZE_OPTIONS = [10, 20, 30] as const;
export type PageSizeOption = (typeof PAGE_SIZE_OPTIONS)[number];

interface FloatingPaginationDockProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: PageSizeOption;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: PageSizeOption) => void;
  onScrollToDirectory: () => void;
}

export function FloatingPaginationDock({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
  onScrollToDirectory,
}: FloatingPaginationDockProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dockRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    const handleOutsideClick = (e: MouseEvent | TouchEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
    };
  }, [isOpen]);

  if (totalItems === 0) return null;

  const startItem = (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, totalItems);
  const canPrev = currentPage > 1;
  const canNext = currentPage < totalPages;
  const pageNumbers = Array.from({ length: totalPages }, (_, idx) => idx + 1);

  return (
    <div
      ref={dockRef}
      aria-label="Pinned pagination accessibility dock"
      className="fixed right-2 sm:right-3 top-1/2 -translate-y-1/2 z-40 flex items-center gap-2 pointer-events-none"
    >
      {/* Expanded Accessibility Pagination Panel (opens leftward from pinned right-middle rail) */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, x: 16, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 16, scale: 0.96 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            role="dialog"
            aria-label="Directory page controls"
            className="pointer-events-auto w-[264px] sm:w-[292px] rounded-2xl bg-[#08141E]/95 backdrop-blur-md border border-white/20 shadow-2xl text-white p-4 space-y-3.5"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-2 border-b border-white/15 pb-2.5">
              <div>
                <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-widest text-[#16B59C]">
                  <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Quick Pagination</span>
                </div>
                <div className="text-xs font-bold text-slate-200 mt-1 tabular-nums">
                  Showing {startItem}–{endItem} of {totalItems}{' '}
                  {totalItems === 1 ? 'item' : 'items'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close pagination panel"
                className="min-w-[36px] min-h-[36px] rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EDE722]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* First / Prev / Current / Next / Last Bar */}
            <div className="flex items-center justify-between gap-1.5 bg-[#0D1E2E] rounded-xl p-1.5 border border-white/10">
              <button
                type="button"
                disabled={!canPrev}
                onClick={() => onPageChange(1)}
                aria-label="First page"
                title="First page"
                className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-white hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EDE722]"
              >
                <ChevronsLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={!canPrev}
                onClick={() => onPageChange(currentPage - 1)}
                aria-label="Previous page"
                title="Previous page"
                className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-white hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EDE722]"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>

              <div className="px-2 text-center">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Page
                </div>
                <div className="text-sm font-extrabold text-[#EDE722] tabular-nums leading-tight">
                  {currentPage} / {totalPages}
                </div>
              </div>

              <button
                type="button"
                disabled={!canNext}
                onClick={() => onPageChange(currentPage + 1)}
                aria-label="Next page"
                title="Next page"
                className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-white hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EDE722]"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={!canNext}
                onClick={() => onPageChange(totalPages)}
                aria-label="Last page"
                title="Last page"
                className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-white hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EDE722]"
              >
                <ChevronsRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Direct Numbered Page Grid */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                Jump to Page
              </div>
              <div className="grid grid-cols-5 gap-1.5 max-h-40 overflow-y-auto pr-0.5">
                {pageNumbers.map((pageNum) => {
                  const isActive = pageNum === currentPage;
                  return (
                    <button
                      key={pageNum}
                      type="button"
                      onClick={() => onPageChange(pageNum)}
                      aria-label={`Go to page ${pageNum}`}
                      aria-current={isActive ? 'page' : undefined}
                      className={`min-h-[38px] rounded-lg text-xs font-extrabold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EDE722] ${
                        isActive
                          ? 'bg-[#EDE722] text-[#08141E]'
                          : 'bg-white/10 text-slate-100 hover:bg-white/20'
                      }`}
                    >
                      {pageNum}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Page Size / Density Selector */}
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/15">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-300 whitespace-nowrap">
                Per Page
              </span>
              <div className="inline-flex items-center gap-1 bg-[#0D1E2E] p-1 rounded-lg border border-white/10">
                {PAGE_SIZE_OPTIONS.map((size) => {
                  const active = pageSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={() => onPageSizeChange(size)}
                      aria-pressed={active}
                      className={`min-w-[34px] min-h-[30px] px-2 rounded-md text-xs font-extrabold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EDE722] ${
                        active
                          ? 'bg-[#16B59C] text-[#08141E]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Jump to Directory Top */}
            <button
              type="button"
              onClick={() => {
                onScrollToDirectory();
                setIsOpen(false);
              }}
              className="w-full min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-extrabold uppercase tracking-wider text-white flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EDE722]"
            >
              <ArrowUp className="w-3.5 h-3.5 text-[#EDE722]" aria-hidden="true" />
              <span>Directory Top</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Pinned Right-Middle Assistive Accessibility Rail */}
      <nav
        aria-label="Floating right-side pagination"
        className="pointer-events-auto flex flex-col items-center gap-1 p-1.5 rounded-2xl bg-[#08141E]/95 backdrop-blur-md border border-white/25 shadow-2xl text-white"
      >
        <button
          type="button"
          disabled={!canPrev}
          onClick={() => onPageChange(currentPage - 1)}
          aria-label="Previous page"
          title="Previous page"
          className="min-w-[44px] min-h-[44px] rounded-xl flex flex-col items-center justify-center text-white hover:bg-white/15 active:scale-95 disabled:opacity-30 disabled:pointer-events-none transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EDE722]"
        >
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          <span className="text-[8px] font-extrabold uppercase tracking-wider text-slate-300 leading-none mt-0.5">
            Prev
          </span>
        </button>

        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-label={`Open page switcher (Page ${currentPage} of ${totalPages})`}
          title={`Page ${currentPage} of ${totalPages} — Tap to switch pages`}
          className={`min-w-[44px] min-h-[50px] px-1 rounded-xl flex flex-col items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
            isOpen
              ? 'bg-[#16B59C] text-[#08141E]'
              : 'bg-[#EDE722] text-[#08141E] hover:bg-[#F5F049]'
          }`}
        >
          <span className="text-[8px] font-extrabold uppercase tracking-widest leading-none opacity-80">
            Page
          </span>
          <span className="text-xs font-black tabular-nums leading-tight mt-0.5 whitespace-nowrap">
            {currentPage}/{totalPages}
          </span>
        </button>

        <button
          type="button"
          disabled={!canNext}
          onClick={() => onPageChange(currentPage + 1)}
          aria-label="Next page"
          title="Next page"
          className="min-w-[44px] min-h-[44px] rounded-xl flex flex-col items-center justify-center text-white hover:bg-white/15 active:scale-95 disabled:opacity-30 disabled:pointer-events-none transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EDE722]"
        >
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
          <span className="text-[8px] font-extrabold uppercase tracking-wider text-slate-300 leading-none mt-0.5">
            Next
          </span>
        </button>
      </nav>
    </div>
  );
}
