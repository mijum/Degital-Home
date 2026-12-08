'use client';

import React from 'react';
import { LazyMotion } from 'framer-motion';

const loadMotionFeatures = () =>
  import('framer-motion').then((mod) => mod.domMax);

export function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={loadMotionFeatures} strict>
      {children}
    </LazyMotion>
  );
}
