'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { m, useReducedMotion } from 'framer-motion';
import { BadgeCheck, Pause, Play, Shuffle, Star } from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import { formatReviewCount, getReviewStats } from '@/lib/review-stats';
import type { Review } from '@/types/store';

const ROTATE_INTERVAL_MS = 6500;
const FLOAT_DELAYS = ['', 'glass-float-delay-1', 'glass-float-delay-2'];

function pickNextWindow(start: number, count: number, source: Review[]) {
  if (source.length === 0) return [];
  const limit = Math.min(count, source.length);
  const result = [];
  for (let i = 0; i < limit; i += 1) {
    result.push(source[(start + i) % source.length]);
  }
  return result;
}

interface CustomerReviewsProps {
  reviews?: Review[];
}

const NO_REVIEWS: Review[] = [];

/** Shows CMS reviews only. With none, the whole section stays away: never fill it with sample reviews. */
export function CustomerReviews({ reviews = NO_REVIEWS }: CustomerReviewsProps) {
  const reviewPool = reviews;
  const stats = getReviewStats(reviewPool);
  const poolSignature = reviewPool.map((r) => r.id).join('|');
  const shouldReduceMotion = useReducedMotion();
  const [shuffledState, setShuffledState] = useState<{
    sig: string;
    items: Review[];
  } | null>(null);
  const [offset, setOffset] = useState(0);
  const [shuffleBatch, setShuffleBatch] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  const visibleReviews =
    shuffledState && shuffledState.sig === poolSignature
      ? shuffledState.items
      : pickNextWindow(offset, 3, reviewPool);

  const shuffleReviews = useCallback(() => {
    const pool = [...reviewPool];
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    setShuffledState({
      sig: poolSignature,
      items: pool.slice(0, Math.min(3, pool.length)),
    });
    setShuffleBatch((b) => b + 1);
  }, [reviewPool, poolSignature]);

  useEffect(() => {
    if (shouldReduceMotion || isHovered || isPaused || reviewPool.length <= 3)
      return;
    const timer = window.setInterval(() => {
      setShuffledState(null);
      setOffset((prev) => (prev + 3) % reviewPool.length);
      setShuffleBatch((b) => b + 1);
    }, ROTATE_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [shouldReduceMotion, isHovered, isPaused, reviewPool.length]);

  if (stats.average === null) return null;

  return (
    <section
      id="reviews"
      className="mx-auto max-w-7xl scroll-mt-28 px-4 pt-16 sm:px-6 lg:pt-20"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocusCapture={() => setIsHovered(true)}
      onBlurCapture={() => setIsHovered(false)}
    >
      <div className="mb-8 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <span className="glass-sm theme-text-emerald inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider">
            <BadgeCheck
              className="h-3.5 w-3.5 text-emerald-500"
              aria-hidden="true"
            />
            Customer Reviews
          </span>
          <h2 className="theme-text-primary mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
            What Our Customers Say
          </h2>
          <p className="theme-text-muted mt-1.5 text-sm font-medium tabular-nums">
            {stats.average} out of 5, from {formatReviewCount(stats.count)}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsPaused((p) => !p)}
            aria-label={
              isPaused ? 'Resume review rotation' : 'Pause review rotation'
            }
            className="glass-sm theme-text-secondary inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97]"
          >
            {isPaused || shouldReduceMotion ? (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Play</span>
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pause</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={shuffleReviews}
            className="glass-sm theme-text-accent inline-flex h-10 items-center gap-2 rounded-full px-4 text-xs font-bold transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97] sm:text-sm"
          >
            <Shuffle className="h-4 w-4" aria-hidden="true" />
            Shuffle Reviews
          </button>
        </div>
      </div>

      <m.div
        key={shuffleBatch}
        initial={
          shouldReduceMotion || shuffleBatch === 0
            ? false
            : { opacity: 0.88, y: 6 }
        }
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        className="grid grid-cols-1 gap-5 md:grid-cols-3"
      >
        {visibleReviews.map((review, idx) => (
          <GlassCard
            key={review.id}
            as="article"
            tier="md"
            floatClassName={`float-slow ${FLOAT_DELAYS[idx % FLOAT_DELAYS.length]}`}
            className="group flex flex-col justify-between overflow-hidden rounded-3xl p-6 transition-transform duration-300 ease-out hover:-translate-y-1.5 hover:[animation-play-state:paused]"
          >
            <div className="relative z-10">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${review.avatar_gradient} text-sm font-extrabold text-white shadow-md transition-transform duration-300 ease-out group-hover:scale-105`}
                  >
                    {review.initials}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h3 className="theme-text-primary text-sm font-extrabold">
                        {review.customer_name}
                      </h3>
                      {review.verified && (
                        <BadgeCheck
                          className="h-4 w-4 text-emerald-500"
                          aria-label="Verified buyer"
                        />
                      )}
                    </div>
                    <p className="theme-text-muted text-xs font-medium">
                      {review.city}, BD
                    </p>
                  </div>
                </div>

                <div
                  className="flex items-center gap-0.5"
                  aria-label={`${review.rating} out of 5 stars`}
                >
                  {Array.from({ length: review.rating }).map((_, i) => (
                    <Star
                      key={i}
                      className="h-3.5 w-3.5 fill-amber-400 text-amber-400"
                      aria-hidden="true"
                    />
                  ))}
                </div>
              </div>

              <p className="theme-text-secondary mt-4 text-sm font-medium leading-relaxed">
                &ldquo;{review.comment}&rdquo;
              </p>
            </div>

            <div className="theme-divider relative z-10 mt-5 border-t pt-3">
              <span className="theme-text-muted text-xs font-semibold">
                {review.plan_tag}
              </span>
            </div>
          </GlassCard>
        ))}
      </m.div>
    </section>
  );
}
