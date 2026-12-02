'use client';

import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

export default function RootTemplate({
  children,
}: {
  children: React.ReactNode;
}) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
      transformTemplate={(_, generated) => {
        if (
          !generated ||
          generated === 'none' ||
          generated.includes('translateY(0px)') ||
          generated.includes('translate3d(0px, 0px, 0px)')
        ) {
          return 'none';
        }
        return generated;
      }}
    >
      {children}
    </motion.div>
  );
}
