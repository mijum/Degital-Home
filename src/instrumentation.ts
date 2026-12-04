import { PHASE_PRODUCTION_BUILD } from 'next/constants';

export async function register() {
  // Validate production environment before the server handles any requests,
  // while skipping static `next build` analysis (`phase-production-build`).
  if (
    process.env.NODE_ENV === 'production' &&
    process.env.NEXT_PHASE !== PHASE_PRODUCTION_BUILD &&
    process.env.NEXT_RUNTIME !== 'edge'
  ) {
    const { assertProductionEnvReady } = await import('../backend/lib/env');
    assertProductionEnvReady();
  }
}
