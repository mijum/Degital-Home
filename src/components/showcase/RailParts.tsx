'use client';

import React from 'react';

/** Little retail price tag hanging beside a card hook, themed cleanly via CSS tokens. */
export function HangTag({
  label,
  tilt = -8,
  className = '',
  style,
}: {
  label: string;
  tilt?: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div className={`pointer-events-none absolute ${className}`} style={style}>
      <div
        className="rail-hang-tag relative origin-top-left whitespace-nowrap rounded-[4px] px-1.5 pb-[3px] pt-[7px] text-[10px] font-extrabold leading-none tracking-tight tabular-nums"
        style={{ transform: `rotate(${tilt}deg)` }}
      >
        <span
          aria-hidden="true"
          className="rail-hang-tag-hole absolute left-1/2 top-[2px] h-[3px] w-[3px] -translate-x-1/2 rounded-full"
        />
        {label}
      </div>
    </div>
  );
}

/** Metallic wire hook that curls over a curved rail whose centre sits at y = 0 of the parent. */
export function RailHook({ length = 24 }: { length?: number }) {
  return (
    <svg
      className="pointer-events-none absolute left-1/2 -translate-x-1/2"
      style={{ top: -9 }}
      width="22"
      height={length + 9}
      viewBox={`0 0 22 ${length + 9}`}
      fill="none"
      aria-hidden="true"
    >
      <path
        d={`M6.5 10 A 5 5 0 1 1 11 14 L 11 ${length + 9}`}
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        className="rail-hook-stroke"
      />
    </svg>
  );
}

/** Minimal brushed-metal clip clasp where the wire hook meets the card's hanger slot. */
export function CardClip({ width }: { width: number }) {
  const neck = Math.max(8, width * 0.075);
  const clipW = Math.max(18, Math.min(26, width * 0.24));
  const h = neck + 6;
  const mid = width / 2;
  return (
    <svg
      className="pointer-events-none absolute left-0"
      style={{ top: -neck }}
      width={width}
      height={h}
      viewBox={`0 0 ${width} ${h}`}
      fill="none"
      aria-hidden="true"
    >
      <rect
        x={mid - 2.2}
        y={0}
        width={4.4}
        height={neck + 2}
        rx={2}
        fill="currentColor"
        className="rail-clip-stem"
      />
      <rect
        x={mid - clipW / 2}
        y={neck - 1}
        width={clipW}
        height={6}
        rx={3}
        fill="currentColor"
        className="rail-clip-bar"
      />
    </svg>
  );
}

/** Brushed-metal gradient shared by straight rails (Milestone 4+ ready). */
export const METAL_ROD =
  'linear-gradient(180deg,#fdfdfd 0%,#d9dadd 28%,#a4a7ad 55%,#c9cbcf 72%,#eef0f2 100%)';
