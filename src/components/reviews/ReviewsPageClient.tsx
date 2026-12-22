'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { m } from 'framer-motion';
import {
  ArrowRight,
  BadgeCheck,
  MapPin,
  Search,
  Sparkles,
  Star,
} from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import { getReviewStats } from '@/lib/review-stats';
import type { Review } from '@/types/store';

const PLAN_FILTERS = [
  'All Reviews',
  'Netflix',
  'ChatGPT',
  'Gemini',
  'Claude',
  'Spotify',
  'Crunchyroll',
] as const;

type PlanFilter = (typeof PLAN_FILTERS)[number];

const FLOAT_DELAYS = [
  '',
  'glass-float-delay-1',
  'glass-float-delay-2',
  'glass-float-delay-3',
];

const NO_REVIEWS: Review[] = [];

/** Shows CMS reviews only; an empty list says so and is never filled with sample reviews. */
export function ReviewsPageClient({
  reviews: pool = NO_REVIEWS,
  isLoading = false,
}: {
  reviews?: Review[];
  isLoading?: boolean;
}) {
  const [selectedPlan, setSelectedPlan] = useState<PlanFilter>('All Reviews');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredReviews = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pool.filter((r) => {
      const matchesPlan =
        selectedPlan === 'All Reviews' ||
        r.plan_tag.toLowerCase().includes(selectedPlan.toLowerCase()) ||
        r.comment.toLowerCase().includes(selectedPlan.toLowerCase());
      const matchesSearch =
        !q ||
        r.customer_name.toLowerCase().includes(q) ||
        r.city.toLowerCase().includes(q) ||
        r.plan_tag.toLowerCase().includes(q) ||
        r.comment.toLowerCase().includes(q);
      return matchesPlan && matchesSearch;
    });
  }, [pool, selectedPlan, searchQuery]);

  const stats = useMemo(() => getReviewStats(pool), [pool]);

  return (
    <div className="mx-auto max-w-7xl px-4 pb-20 pt-6 sm:px-6 lg:pt-8">
      {/* Header Hero Card */}
      <section className="mb-6">
        <GlassCard
          tier="md"
          floatClassName="glass-float"
          className="overflow-hidden rounded-3xl p-6 sm:p-10"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none -top-16 left-1/4 absolute h-64 w-64 rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(16, 185, 129, 0.2) 0%, transparent 70%)',
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none top-4 right-1/4 absolute h-72 w-72 rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(99, 102, 241, 0.18) 0%, transparent 70%)',
            }}
          />

          <div className="relative z-10 flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {stats.verifiedCount > 0 && (
                  <span className="glass-sm theme-text-emerald inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold">
                    <BadgeCheck
                      className="h-3.5 w-3.5 text-emerald-500"
                      aria-hidden="true"
                    />
                    Verified Bangladeshi Buyers
                  </span>
                )}
                <span className="glass-sm theme-text-accent inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  All 64 Districts Covered
                </span>
              </div>

              <h1 className="theme-text-primary text-3xl font-extrabold tracking-tight sm:text-5xl">
                Customer Reviews
              </h1>
              <p className="theme-text-secondary max-w-xl text-sm font-medium leading-relaxed sm:text-base">
                What customers say after buying a plan with bKash or Nagad.
              </p>
            </div>

            {/* Rating Summary Tiles, computed from the reviews below */}
            {stats.average !== null && (
              <div className="grid w-full grid-cols-3 gap-2.5 sm:w-auto sm:gap-3">
                <div className="glass-inset flex min-w-[100px] flex-col items-center justify-center rounded-2xl px-3 py-3 text-center sm:px-4">
                  <div className="flex items-center gap-1">
                    <span className="theme-text-primary text-lg font-extrabold tabular-nums sm:text-xl">
                      {stats.average}
                    </span>
                    <Star
                      className="h-4 w-4 fill-amber-400 text-amber-400"
                      aria-hidden="true"
                    />
                  </div>
                  <span className="theme-text-muted text-[11px] font-semibold">
                    Avg. Rating
                  </span>
                </div>

                <div className="glass-inset flex min-w-[100px] flex-col items-center justify-center rounded-2xl px-3 py-3 text-center sm:px-4">
                  <span className="theme-text-accent text-lg font-extrabold tabular-nums sm:text-xl">
                    {stats.count}
                  </span>
                  <span className="theme-text-muted text-[11px] font-semibold">
                    {stats.count === 1 ? 'Review' : 'Reviews'}
                  </span>
                </div>

                <div className="glass-inset flex min-w-[100px] flex-col items-center justify-center rounded-2xl px-3 py-3 text-center sm:px-4">
                  <span className="theme-text-emerald text-lg font-extrabold tabular-nums sm:text-xl">
                    {Math.round((stats.verifiedCount / stats.count) * 100)}%
                  </span>
                  <span className="theme-text-muted text-[11px] font-semibold">
                    Verified Orders
                  </span>
                </div>
              </div>
            )}
          </div>
        </GlassCard>
      </section>

      {/* Filter & Search Bar */}
      {(isLoading || pool.length > 0) && (
        <section className="mb-7" aria-label="Filter customer reviews">
          <div className="glass-md glass-card glass-grain flex flex-col items-stretch justify-between gap-3 rounded-2xl p-3 md:flex-row md:items-center">
            <div className="custom-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
              {PLAN_FILTERS.map((filter) => {
                const active = selectedPlan === filter;
                return (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => setSelectedPlan(filter)}
                    aria-pressed={active}
                    className={`relative shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold transition-transform duration-150 ease-out active:scale-[0.97] ${
                      active
                        ? 'text-white'
                        : 'glass-inset theme-text-secondary hover:opacity-90'
                    }`}
                  >
                    {active && (
                      <m.span
                        layoutId="reviews-filter-pill"
                        transition={{
                          type: 'spring',
                          stiffness: 500,
                          damping: 34,
                        }}
                        className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 shadow-sm shadow-indigo-500/30"
                      />
                    )}
                    <span className="relative z-10">{filter}</span>
                  </button>
                );
              })}
            </div>

            <div className="relative w-full md:w-64">
              <label htmlFor="reviews-search" className="visually-hidden">
                Search reviews by plan, city, or customer
              </label>
              <Search
                className="theme-text-muted pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="reviews-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search city, plan, or review..."
                className="glass-inset theme-text-primary h-9 w-full rounded-full pl-9 pr-3 text-xs font-medium placeholder:text-slate-400"
              />
            </div>
          </div>
        </section>
      )}

      {/* Reviews Bento Grid */}
      <section aria-label="Verified customer testimonials" className="mb-10">
        {isLoading ? null : pool.length === 0 ? (
          <GlassCard
            tier="md"
            floatClassName="glass-float"
            className="rounded-3xl p-10 text-center"
          >
            <p className="theme-text-primary text-base font-bold">
              No customer reviews yet.
            </p>
            <p className="theme-text-muted mt-1.5 text-sm font-medium">
              Reviews from our customers will appear here.
            </p>
          </GlassCard>
        ) : filteredReviews.length === 0 ? (
          <GlassCard
            tier="md"
            floatClassName="glass-float"
            className="rounded-3xl p-10 text-center"
          >
            <p className="theme-text-primary text-base font-bold">
              No matching customer reviews found.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedPlan('All Reviews');
                setSearchQuery('');
              }}
              className="mt-4 inline-flex items-center rounded-full bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-transform duration-150 hover:bg-indigo-700 active:scale-95"
            >
              Show All Reviews
            </button>
          </GlassCard>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {filteredReviews.map((review, idx) => (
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
                          <h2 className="theme-text-primary text-sm font-extrabold">
                            {review.customer_name}
                          </h2>
                          {review.verified && (
                            <BadgeCheck
                              className="h-4 w-4 text-emerald-500"
                              aria-label="Verified buyer"
                            />
                          )}
                        </div>
                        <p className="theme-text-muted flex items-center gap-1 text-xs font-medium">
                          <MapPin className="h-3 w-3" aria-hidden="true" />
                          <span>{review.city}, BD</span>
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

                <div className="theme-divider relative z-10 mt-5 flex items-center justify-between border-t pt-3">
                  <span className="glass-sm theme-text-accent rounded-full px-3 py-1 text-xs font-bold">
                    {review.plan_tag}
                  </span>
                  {review.verified && (
                    <span className="theme-text-emerald text-[11px] font-bold">
                      Verified Order
                    </span>
                  )}
                </div>
              </GlassCard>
            ))}
          </div>
        )}
      </section>

      {/* Bottom CTA Banner */}
      <section>
        <GlassCard
          tier="md"
          floatClassName="glass-float"
          className="flex flex-col items-start justify-between gap-5 rounded-3xl p-6 sm:flex-row sm:items-center sm:p-8"
        >
          <div>
            <h2 className="theme-text-primary text-xl font-extrabold sm:text-2xl">
              Ready to pick your plan?
            </h2>
            <p className="theme-text-secondary mt-1 text-xs font-medium sm:text-sm">
              Pick your streaming or AI subscription and get activated in
              minutes with bKash or Nagad.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/products"
              prefetch={true}
              className="brand-cta group inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold text-white ring-1 ring-white/20 transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97]"
            >
              <span>Explore All Plans</span>
              <ArrowRight
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
            <Link
              href="/why-us"
              prefetch={true}
              className="glass-sm theme-text-primary inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-bold transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97]"
            >
              Why Choose Us
            </Link>
          </div>
        </GlassCard>
      </section>
    </div>
  );
}
