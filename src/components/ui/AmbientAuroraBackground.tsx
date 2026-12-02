'use client';

import React from 'react';
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'framer-motion';

export function AmbientAuroraBackground() {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const { scrollYProgress } = useScroll();

  const orbOneY = useTransform(scrollYProgress, [0, 1], ['0%', '22%']);
  const orbOneX = useTransform(scrollYProgress, [0, 1], ['0%', '8%']);
  const orbTwoY = useTransform(scrollYProgress, [0, 1], ['0%', '-18%']);
  const orbTwoX = useTransform(scrollYProgress, [0, 1], ['0%', '-10%']);
  const orbThreeY = useTransform(scrollYProgress, [0, 1], ['0%', '15%']);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      {/* Scroll-linked ambient aurora orbs (compositor transform-only, zero backdrop-filter cost) */}
      <motion.div
        style={
          shouldReduceMotion
            ? undefined
            : { y: orbOneY, x: orbOneX }
        }
        className="aurora-orb aurora-orb-primary -left-24 -top-20 absolute h-[420px] w-[420px] rounded-full opacity-75"
      />
      <motion.div
        style={
          shouldReduceMotion
            ? undefined
            : { y: orbTwoY, x: orbTwoX }
        }
        className="aurora-orb aurora-orb-secondary -right-24 top-[18%] absolute h-[460px] w-[460px] rounded-full opacity-70"
      />
      <motion.div
        style={
          shouldReduceMotion
            ? undefined
            : { y: orbThreeY }
        }
        className="aurora-orb aurora-orb-tertiary -bottom-28 left-[28%] absolute h-[440px] w-[440px] rounded-full opacity-65"
      />
    </div>
  );
}
