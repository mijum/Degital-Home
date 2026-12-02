'use client';

import React, { useCallback, useRef } from 'react';
import {
  computeRelativeMouseCoords,
  type GlassTier,
} from '@/lib/liquid-glass';

const TIER_CLASS_MAP: Record<GlassTier, string> = {
  sm: 'glass-sm',
  md: 'glass-md glass-card',
  lg: 'glass-lg glass-card',
};

export interface GlassCardProps extends React.HTMLAttributes<HTMLElement> {
  as?: 'div' | 'article' | 'section' | 'aside';
  tier?: GlassTier;
  interactive?: boolean;
  floatClassName?: string;
  accentGlow?: string;
  children: React.ReactNode;
}

export function GlassCard({
  as: Component = 'div',
  tier = 'md',
  interactive = true,
  floatClassName = '',
  accentGlow,
  className = '',
  style,
  onMouseMove,
  children,
  ...rest
}: GlassCardProps) {
  const ref = useRef<HTMLElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const handleMouseMove = useCallback(
    (event: React.MouseEvent<HTMLElement>) => {
      onMouseMove?.(event);
      if (!interactive) return;

      const el = ref.current;
      if (!el) return;

      const { clientX, clientY } = event;
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }

      rafRef.current = window.requestAnimationFrame(() => {
        const rect = el.getBoundingClientRect();
        const coords = computeRelativeMouseCoords(clientX, clientY, rect);
        el.style.setProperty('--mouse-x', `${coords.x}px`);
        el.style.setProperty('--mouse-y', `${coords.y}px`);
        el.style.setProperty('--mouse-x-pct', `${coords.xPercent}%`);
        el.style.setProperty('--mouse-y-pct', `${coords.yPercent}%`);
      });
    },
    [interactive, onMouseMove]
  );

  const combinedStyle: React.CSSProperties = {
    ...(accentGlow
      ? ({ '--card-accent-glow': accentGlow } as React.CSSProperties)
      : {}),
    ...style,
  };

  return (
    <Component
      ref={ref as React.RefObject<HTMLDivElement>}
      onMouseMove={handleMouseMove}
      style={combinedStyle}
      className={`${TIER_CLASS_MAP[tier]} ${
        interactive ? 'glass-specular-track' : ''
      } glass-grain relative ${floatClassName} ${className}`.trim()}
      {...rest}
    >
      {children}
    </Component>
  );
}
