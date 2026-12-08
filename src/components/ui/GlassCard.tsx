'use client';

import React, { memo, useCallback, useRef } from 'react';
import { useIsFinePointer } from '@/components/ui/useSupportsPopover';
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

export const GlassCard = memo(function GlassCard({
  as: Component = 'div',
  tier = 'md',
  interactive = true,
  floatClassName = '',
  accentGlow,
  className = '',
  style,
  onMouseEnter,
  onMouseMove,
  children,
  ...rest
}: GlassCardProps) {
  const ref = useRef<HTMLElement | null>(null);
  const sheenRef = useRef<HTMLSpanElement | null>(null);
  const rectRef = useRef<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);
  const rafRef = useRef<number | null>(null);
  const isFinePointer = useIsFinePointer();
  const enableSpecular = interactive && isFinePointer;

  const handleMouseEnter = useCallback(
    (event: React.MouseEvent<HTMLElement>) => {
      onMouseEnter?.(event);
      if (!enableSpecular || !ref.current) return;
      const r = ref.current.getBoundingClientRect();
      rectRef.current = {
        left: r.left,
        top: r.top,
        width: r.width,
        height: r.height,
      };
    },
    [enableSpecular, onMouseEnter]
  );

  const handleMouseMove = useCallback(
    (event: React.MouseEvent<HTMLElement>) => {
      onMouseMove?.(event);
      if (!enableSpecular) return;

      const sheen = sheenRef.current;
      const el = ref.current;
      if (!sheen || !el) return;

      const { clientX, clientY } = event;
      if (rafRef.current !== null) return;

      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        const rect = rectRef.current ?? el.getBoundingClientRect();
        const coords = computeRelativeMouseCoords(clientX, clientY, rect);
        sheen.style.setProperty('--mouse-x', `${coords.x}px`);
        sheen.style.setProperty('--mouse-y', `${coords.y}px`);
      });
    },
    [enableSpecular, onMouseMove]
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
      onMouseEnter={enableSpecular || onMouseEnter ? handleMouseEnter : undefined}
      onMouseMove={enableSpecular || onMouseMove ? handleMouseMove : undefined}
      style={combinedStyle}
      className={`${TIER_CLASS_MAP[tier]} ${
        enableSpecular ? 'glass-specular-track' : ''
      } glass-grain relative ${floatClassName} ${className}`.trim()}
      {...rest}
    >
      {enableSpecular && (
        <span
          ref={sheenRef}
          aria-hidden="true"
          className="glass-specular-layer pointer-events-none"
        />
      )}
      {children}
    </Component>
  );
});
