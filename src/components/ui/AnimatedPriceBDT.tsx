'use client';

import React, { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { splitBdtPriceTokens } from '@/lib/liquid-glass';

interface AnimatedPriceBDTProps {
  amount: number;
  className?: string;
  suffix?: string;
  suffixClassName?: string;
}

const DIGIT_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 30,
  mass: 0.7,
};

export function AnimatedPriceBDT({
  amount,
  className = '',
  suffix,
  suffixClassName = 'theme-text-muted text-xs font-semibold ml-1',
}: AnimatedPriceBDTProps) {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const tokens = useMemo(() => splitBdtPriceTokens(amount), [amount]);
  const [initialAmount] = useState(amount);
  const hasChangedAmount = amount !== initialAmount;

  return (
    <span
      className={`inline-flex items-baseline tabular-nums ${className}`.trim()}
      aria-label={`৳${amount.toLocaleString('en-BD')}${suffix ?? ''}`}
    >
      <span
        aria-hidden="true"
        className="inline-flex items-baseline overflow-hidden"
      >
        {tokens.map((token) => {
          if (!token.isDigit || shouldReduceMotion) {
            return (
              <span key={token.id} className="inline-block">
                {token.char}
              </span>
            );
          }

          return (
            <span
              key={token.id}
              className="relative inline-flex overflow-hidden leading-none"
            >
              <motion.span
                key={`${token.id}-${token.char}`}
                initial={
                  hasChangedAmount
                    ? { y: '70%', opacity: 0.35 }
                    : false
                }
                animate={{ y: '0%', opacity: 1 }}
                transition={DIGIT_SPRING}
                className="inline-block"
              >
                {token.char}
              </motion.span>
            </span>
          );
        })}
      </span>
      {suffix && (
        <span aria-hidden="true" className={suffixClassName}>
          {suffix}
        </span>
      )}
    </span>
  );
}
