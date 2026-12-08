'use client';

import React, { useSyncExternalStore } from 'react';

interface DustMote {
  id: number;
  left: string;
  top: string;
  sizePx: number;
  durationSec: number;
  delaySec: number;
  driftX: string;
  driftY: string;
  tone: 'indigo' | 'cyan' | 'pearl';
  desktopOnly?: boolean;
}

const DUST_MOTES: DustMote[] = [
  { id: 1, left: '6%', top: '86%', sizePx: 2.5, durationSec: 15, delaySec: 0, driftX: '14px', driftY: '-85px', tone: 'indigo' },
  { id: 2, left: '14%', top: '68%', sizePx: 3.2, durationSec: 18, delaySec: 1.4, driftX: '-12px', driftY: '-95px', tone: 'cyan' },
  { id: 3, left: '22%', top: '92%', sizePx: 2.0, durationSec: 16, delaySec: 2.8, driftX: '18px', driftY: '-110px', tone: 'pearl' },
  { id: 4, left: '31%', top: '74%', sizePx: 3.6, durationSec: 20, delaySec: 0.7, driftX: '-15px', driftY: '-90px', tone: 'indigo' },
  { id: 5, left: '42%', top: '88%', sizePx: 2.2, durationSec: 17, delaySec: 3.5, driftX: '12px', driftY: '-100px', tone: 'cyan' },
  { id: 6, left: '53%', top: '78%', sizePx: 3.0, durationSec: 19, delaySec: 1.9, driftX: '-16px', driftY: '-105px', tone: 'pearl' },
  { id: 7, left: '64%', top: '90%', sizePx: 2.4, durationSec: 15, delaySec: 4.1, driftX: '14px', driftY: '-92px', tone: 'indigo' },
  { id: 8, left: '75%', top: '72%', sizePx: 3.5, durationSec: 21, delaySec: 0.9, driftX: '-14px', driftY: '-98px', tone: 'cyan' },
  { id: 9, left: '84%', top: '85%', sizePx: 2.2, durationSec: 16, delaySec: 2.4, driftX: '15px', driftY: '-88px', tone: 'pearl' },
  { id: 10, left: '93%', top: '76%', sizePx: 2.8, durationSec: 18, delaySec: 3.2, driftX: '-12px', driftY: '-96px', tone: 'indigo' },
  { id: 11, left: '10%', top: '42%', sizePx: 2.2, durationSec: 17, delaySec: 1.1, driftX: '16px', driftY: '-82px', tone: 'cyan' },
  { id: 12, left: '28%', top: '36%', sizePx: 3.0, durationSec: 19, delaySec: 2.6, driftX: '-14px', driftY: '-88px', tone: 'pearl' },
  { id: 13, left: '48%', top: '46%', sizePx: 2.5, durationSec: 16, delaySec: 0.4, driftX: '13px', driftY: '-90px', tone: 'indigo' },
  { id: 14, left: '68%', top: '38%', sizePx: 3.4, durationSec: 20, delaySec: 3.8, driftX: '-18px', driftY: '-94px', tone: 'cyan' },
  { id: 15, left: '88%', top: '44%', sizePx: 2.0, durationSec: 15, delaySec: 1.7, driftX: '11px', driftY: '-80px', tone: 'pearl' },
  { id: 16, left: '18%', top: '20%', sizePx: 2.6, durationSec: 18, delaySec: 4.5, driftX: '-13px', driftY: '-76px', tone: 'indigo' },
  { id: 17, left: '4%', top: '58%', sizePx: 1.8, durationSec: 14, delaySec: 2.1, driftX: '15px', driftY: '-85px', tone: 'cyan', desktopOnly: true },
  { id: 18, left: '12%', top: '26%', sizePx: 3.8, durationSec: 22, delaySec: 0.6, driftX: '-16px', driftY: '-100px', tone: 'pearl', desktopOnly: true },
  { id: 19, left: '20%', top: '52%', sizePx: 2.4, durationSec: 17, delaySec: 3.3, driftX: '14px', driftY: '-92px', tone: 'indigo', desktopOnly: true },
  { id: 20, left: '26%', top: '82%', sizePx: 1.9, durationSec: 15, delaySec: 1.5, driftX: '-11px', driftY: '-86px', tone: 'cyan', desktopOnly: true },
  { id: 21, left: '35%', top: '60%', sizePx: 3.2, durationSec: 19, delaySec: 4.2, driftX: '17px', driftY: '-95px', tone: 'pearl', desktopOnly: true },
  { id: 22, left: '39%', top: '22%', sizePx: 2.1, durationSec: 16, delaySec: 0.8, driftX: '-14px', driftY: '-84px', tone: 'indigo', desktopOnly: true },
  { id: 23, left: '46%', top: '66%', sizePx: 3.6, durationSec: 21, delaySec: 2.9, driftX: '13px', driftY: '-104px', tone: 'cyan', desktopOnly: true },
  { id: 24, left: '52%', top: '28%', sizePx: 2.0, durationSec: 15, delaySec: 1.2, driftX: '-15px', driftY: '-82px', tone: 'pearl', desktopOnly: true },
  { id: 25, left: '58%', top: '56%', sizePx: 2.8, durationSec: 18, delaySec: 3.7, driftX: '16px', driftY: '-90px', tone: 'indigo', desktopOnly: true },
  { id: 26, left: '62%', top: '18%', sizePx: 2.3, durationSec: 17, delaySec: 0.3, driftX: '-12px', driftY: '-78px', tone: 'cyan', desktopOnly: true },
  { id: 27, left: '71%', top: '62%', sizePx: 3.9, durationSec: 22, delaySec: 2.5, driftX: '18px', driftY: '-108px', tone: 'pearl', desktopOnly: true },
  { id: 28, left: '77%', top: '26%', sizePx: 2.1, durationSec: 16, delaySec: 4.0, driftX: '-14px', driftY: '-84px', tone: 'indigo', desktopOnly: true },
  { id: 29, left: '82%', top: '54%', sizePx: 2.9, durationSec: 19, delaySec: 1.6, driftX: '12px', driftY: '-92px', tone: 'cyan', desktopOnly: true },
  { id: 30, left: '89%', top: '64%', sizePx: 3.3, durationSec: 20, delaySec: 3.0, driftX: '-17px', driftY: '-96px', tone: 'pearl', desktopOnly: true },
  { id: 31, left: '95%', top: '32%', sizePx: 2.2, durationSec: 15, delaySec: 0.5, driftX: '11px', driftY: '-80px', tone: 'indigo', desktopOnly: true },
  { id: 32, left: '50%', top: '94%', sizePx: 2.7, durationSec: 18, delaySec: 2.2, driftX: '-13px', driftY: '-102px', tone: 'cyan', desktopOnly: true },
  { id: 33, left: '8%', top: '14%', sizePx: 2.6, durationSec: 17, delaySec: 2.9, driftX: '12px', driftY: '-76px', tone: 'pearl', desktopOnly: true },
  { id: 34, left: '33%', top: '12%', sizePx: 1.7, durationSec: 15, delaySec: 1.3, driftX: '-10px', driftY: '-74px', tone: 'cyan', desktopOnly: true },
  { id: 35, left: '66%', top: '14%', sizePx: 3.1, durationSec: 20, delaySec: 3.4, driftX: '14px', driftY: '-80px', tone: 'indigo', desktopOnly: true },
  { id: 36, left: '91%', top: '16%', sizePx: 2.5, durationSec: 18, delaySec: 0.9, driftX: '-13px', driftY: '-78px', tone: 'pearl', desktopOnly: true },
];

function subscribeAmbientAllowance(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  mq?.addEventListener('change', onStoreChange);
  const observer =
    typeof MutationObserver !== 'undefined'
      ? new MutationObserver(onStoreChange)
      : null;
  if (observer && typeof document !== 'undefined') {
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-perf'],
    });
  }
  return () => {
    mq?.removeEventListener('change', onStoreChange);
    observer?.disconnect();
  };
}

function getAmbientAllowedClient(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  if (document.documentElement.dataset.perf === 'lite') {
    return false;
  }
  if (
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return false;
  }
  return true;
}

export function AmbientDust() {
  const shouldRender = useSyncExternalStore(
    subscribeAmbientAllowance,
    getAmbientAllowedClient,
    () => false
  );

  if (!shouldRender) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      data-ambient-dust="true"
      data-testid="ambient-dust-layer"
      className="print:hidden pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
    >
      {/* Theme-cohesive aurora mesh orbs bound dynamically to --aurora-1/2/3 */}
      <div
        className="pointer-events-none absolute -left-36 -top-28 h-[520px] w-[520px] rounded-full opacity-75"
        style={{
          background:
            'radial-gradient(circle, color-mix(in srgb, var(--aurora-1, #6366f1) 28%, transparent) 0%, color-mix(in srgb, var(--aurora-1, #6366f1) 12%, transparent) 45%, transparent 72%)',
        }}
      />
      <div
        className="pointer-events-none absolute -right-28 top-12 h-[480px] w-[480px] rounded-full opacity-75"
        style={{
          background:
            'radial-gradient(circle, color-mix(in srgb, var(--aurora-3, #ec4899) 22%, transparent) 0%, color-mix(in srgb, var(--aurora-3, #ec4899) 10%, transparent) 45%, transparent 72%)',
        }}
      />
      <div
        className="pointer-events-none absolute left-1/3 top-1/3 h-[560px] w-[560px] -translate-x-1/2 rounded-full opacity-75"
        style={{
          background:
            'radial-gradient(circle, color-mix(in srgb, var(--aurora-2, #06b6d4) 24%, transparent) 0%, color-mix(in srgb, var(--aurora-2, #06b6d4) 10%, transparent) 46%, transparent 72%)',
        }}
      />
      <div
        className="pointer-events-none absolute -bottom-36 right-1/4 h-[520px] w-[520px] rounded-full opacity-70"
        style={{
          background:
            'radial-gradient(circle, color-mix(in srgb, var(--aurora-2, #10b981) 22%, transparent) 0%, color-mix(in srgb, var(--aurora-1, #6366f1) 9%, transparent) 46%, transparent 72%)',
        }}
      />

      {DUST_MOTES.map((mote) => (
        <span
          key={mote.id}
          className={`ambient-dust-mote ambient-dust-${mote.tone} ${
            mote.desktopOnly ? 'hidden md:block' : 'block'
          }`}
          style={
            {
              left: mote.left,
              top: mote.top,
              width: `${mote.sizePx}px`,
              height: `${mote.sizePx}px`,
              '--dust-duration': `${mote.durationSec}s`,
              '--dust-delay': `-${mote.delaySec}s`,
              '--dust-drift-x': mote.driftX,
              '--dust-drift-y': mote.driftY,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
