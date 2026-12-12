import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export function BrandLogo({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="48" height="48" rx="12" fill="#160609" stroke="#650D20" strokeWidth="1.5" />
      {/* Stylized lotus petals framing a microphone */}
      <path
        d="M14 29C10 24.5 9.5 18 13.5 14C16.5 16.5 18.5 21.5 18 27"
        stroke="#B5122B"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M34 29C38 24.5 38.5 18 34.5 14C31.5 16.5 29.5 21.5 30 27"
        stroke="#B5122B"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M11 33C16.5 35.5 31.5 35.5 37 33"
        stroke="#E11D3F"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {/* Central Voice Microphone */}
      <rect x="20.5" y="11" width="7" height="13" rx="3.5" fill="#E11D3F" />
      <path
        d="M16.5 21C16.5 25.1421 19.8579 28.5 24 28.5C28.1421 28.5 31.5 25.1421 31.5 21"
        stroke="#FAFAFA"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path d="M24 28.5V33.5" stroke="#FAFAFA" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full px-4 sm:px-0 pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={`pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg ${
            t.type === 'error'
              ? 'bg-[#1D0B10] border-[#E11D3F]/60 text-white'
              : t.type === 'success'
              ? 'bg-[#111914] border-emerald-700/60 text-white'
              : 'bg-[#181316] border-[#34252B] text-white'
          }`}
        >
          {t.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-[#E11D3F] shrink-0 mt-0.5" />
          ) : t.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <Info className="w-4 h-4 text-neutral-300 shrink-0 mt-0.5" />
          )}
          <span className="flex-1 leading-snug">{t.text}</span>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            aria-label="Dismiss notification"
            className="text-neutral-400 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  destructive = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md rounded-xl border border-[#34252B] bg-[#181316] p-6 shadow-2xl">
        <h3 className="text-lg font-semibold text-white">{title}</h3>
        <p className="mt-2 text-sm text-neutral-300 leading-relaxed">{description}</p>
        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-[#34252B] text-neutral-200 hover:bg-white/5 transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 text-sm font-medium rounded-lg text-white transition-colors whitespace-nowrap ${
              destructive ? 'bg-[#E11D3F] hover:bg-[#B5122B]' : 'bg-[#B5122B] hover:bg-[#E11D3F]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="rounded-xl border border-dashed border-[#34252B] bg-[#181316]/60 px-6 py-10 text-center">
      <h4 className="text-base font-semibold text-white">{title}</h4>
      <p className="mt-1.5 text-sm text-neutral-400 max-w-md mx-auto">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 inline-flex items-center px-4 py-2 text-sm font-medium rounded-lg bg-[#B5122B] hover:bg-[#E11D3F] text-white transition-colors whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function CashflowChart({
  data,
}: {
  data: Array<{ date: string; sales: number; expenses: number; workIncome: number }>;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const hasAnyValues = data.some((d) => d.sales > 0 || d.expenses > 0 || d.workIncome > 0);

  if (!hasAnyValues) {
    return (
      <div className="h-56 flex flex-col items-center justify-center text-center border border-dashed border-[#34252B] rounded-lg bg-[#09090B]/50 px-4">
        <p className="text-sm font-medium text-neutral-300">No financial entries recorded in the last 14 days</p>
        <p className="text-xs text-neutral-500 mt-1">
          Add sales, expenses, or work income—or load labelled DEMO DATA—to render live cashflow bars.
        </p>
      </div>
    );
  }

  const maxVal = Math.max(
    100,
    ...data.map((d) => Math.max(d.sales + d.workIncome, d.expenses))
  );

  const hovered = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs text-neutral-400">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#E11D3F]" />
            Sales + Work Income
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-neutral-500" />
            Expenses
          </span>
        </div>
        {hovered && (
          <div className="font-mono tabular-nums text-neutral-200">
            {hovered.date.slice(5)} · In: ₹{(hovered.sales + hovered.workIncome).toLocaleString('en-IN')} · Out: ₹
            {hovered.expenses.toLocaleString('en-IN')}
          </div>
        )}
      </div>

      <div className="h-52 flex items-end gap-1.5 sm:gap-2 pt-4 pb-1 border-b border-[#34252B]">
        {data.map((d, idx) => {
          const incomeTotal = d.sales + d.workIncome;
          const incomePct = Math.round((incomeTotal / maxVal) * 100);
          const expensePct = Math.round((d.expenses / maxVal) * 100);
          const isHovered = hoveredIdx === idx;
          return (
            <div
              key={d.date}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className={`flex-1 h-full flex flex-col justify-end items-center gap-1 group cursor-default rounded-t transition-colors ${
                isHovered ? 'bg-white/[0.03]' : ''
              }`}
            >
              <div className="w-full flex items-end justify-center gap-0.5 sm:gap-1 h-44 px-0.5">
                <div
                  style={{ height: `${incomeTotal > 0 ? Math.max(4, incomePct) : 0}%` }}
                  className="w-1/2 max-w-[14px] rounded-t bg-gradient-to-t from-[#650D20] to-[#E11D3F] transition-all"
                  title={`${d.date} Income: ₹${incomeTotal}`}
                />
                <div
                  style={{ height: `${d.expenses > 0 ? Math.max(4, expensePct) : 0}%` }}
                  className="w-1/2 max-w-[14px] rounded-t bg-neutral-600 transition-all"
                  title={`${d.date} Expenses: ₹${d.expenses}`}
                />
              </div>
              <span className="text-[10px] font-mono tabular-nums text-neutral-500 truncate max-w-full">
                {d.date.slice(8)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
