'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  Star,
  Trash2,
} from 'lucide-react';
import type { FaqItem, Review } from '@/types/store';

interface AdminContentClientProps {
  initialReviews: Review[];
  initialFaqs: FaqItem[];
}

export function AdminContentClient({
  initialReviews,
  initialFaqs,
}: AdminContentClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'reviews' | 'faqs'>('reviews');
  const [reviews, setReviews] = useState<Review[]>(initialReviews);
  const [faqs, setFaqs] = useState<FaqItem[]>(initialFaqs);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [savingReview, setSavingReview] = useState(false);
  const [savingFaq, setSavingFaq] = useState(false);

  // Review Form State
  const [revId, setRevId] = useState('');
  const [revName, setRevName] = useState('');
  const [revCity, setRevCity] = useState('Dhaka');
  const [revPlanTag, setRevPlanTag] = useState('');
  const [revRating, setRevRating] = useState<5 | 4>(5);
  const [revComment, setRevComment] = useState('');
  const [revVerified, setRevVerified] = useState(true);

  // FAQ Form State
  const [faqId, setFaqId] = useState('');
  const [faqQuestion, setFaqQuestion] = useState('');
  const [faqAnswer, setFaqAnswer] = useState('');
  const [faqOrder, setFaqOrder] = useState(faqs.length + 1);
  const [faqActive, setFaqActive] = useState(true);

  const resetReviewForm = () => {
    setRevId('');
    setRevName('');
    setRevCity('Dhaka');
    setRevPlanTag('');
    setRevRating(5);
    setRevComment('');
    setRevVerified(true);
  };

  const resetFaqForm = () => {
    setFaqId('');
    setFaqQuestion('');
    setFaqAnswer('');
    setFaqOrder(faqs.length + 1);
    setFaqActive(true);
  };

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingReview(true);
    setError('');
    setStatus('');
    try {
      const res = await fetch('/api/admin/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: revId || undefined,
          customer_name: revName,
          city: revCity,
          plan_tag: revPlanTag,
          rating: revRating,
          comment: revComment,
          verified: revVerified,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        review?: Review;
        error?: string;
      };
      if (res.ok && json.review) {
        const saved = json.review;
        setReviews((prev) =>
          prev.some((r) => r.id === saved.id)
            ? prev.map((r) => (r.id === saved.id ? saved : r))
            : [saved, ...prev]
        );
        setStatus(`Saved review by ${saved.customer_name}.`);
        resetReviewForm();
        router.refresh();
      } else {
        setError(json.error || 'Failed to save customer review.');
      }
    } catch {
      setError('Network error while saving customer review.');
    } finally {
      setSavingReview(false);
    }
  };

  const handleDeleteReview = async (id: string) => {
    setError('');
    setStatus('');
    try {
      const res = await fetch(`/api/admin/reviews/${id}`, { method: 'DELETE' });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.ok) {
        setReviews((prev) => prev.filter((r) => r.id !== id));
        setStatus('Deleted customer review.');
        router.refresh();
      } else {
        setError(json.error || 'Failed to delete customer review.');
      }
    } catch {
      setError('Network error while deleting customer review.');
    }
  };

  const moveFaq = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= faqs.length) return;
    setError('');
    setStatus('');
    const nextFaqs = [...faqs];
    const [moved] = nextFaqs.splice(index, 1);
    nextFaqs.splice(target, 0, moved);
    const reindexed = nextFaqs.map((item, idx) => ({
      ...item,
      sort_order: idx + 1,
    }));
    const previous = faqs;
    setFaqs(reindexed);
    try {
      const changed = [reindexed[index], reindexed[target]];
      for (const item of changed) {
        const res = await fetch('/api/admin/faqs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(item),
        });
        if (!res.ok) {
          throw new Error('Failed');
        }
      }
      setStatus('Updated FAQ display order.');
      router.refresh();
    } catch {
      setFaqs(previous);
      setError('Failed to update FAQ display order.');
    }
  };

  const handleSaveFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingFaq(true);
    setError('');
    setStatus('');
    try {
      const res = await fetch('/api/admin/faqs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: faqId || undefined,
          question: faqQuestion,
          answer: faqAnswer,
          sort_order: faqOrder,
          is_active: faqActive,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        faq?: FaqItem;
        error?: string;
      };
      if (res.ok && json.faq) {
        const saved = json.faq;
        setFaqs((prev) => {
          const next = prev.some((f) => f.id === saved.id)
            ? prev.map((f) => (f.id === saved.id ? saved : f))
            : [...prev, saved];
          return [...next].sort((a, b) => a.sort_order - b.sort_order);
        });
        setStatus('Saved FAQ item.');
        resetFaqForm();
        router.refresh();
      } else {
        setError(json.error || 'Failed to save FAQ item.');
      }
    } catch {
      setError('Network error while saving FAQ item.');
    } finally {
      setSavingFaq(false);
    }
  };

  const handleDeleteFaq = async (id: string) => {
    setError('');
    setStatus('');
    try {
      const res = await fetch(`/api/admin/faqs/${id}`, { method: 'DELETE' });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.ok) {
        setFaqs((prev) => prev.filter((f) => f.id !== id));
        setStatus('Deleted FAQ item.');
        router.refresh();
      } else {
        setError(json.error || 'Failed to delete FAQ item.');
      }
    } catch {
      setError('Network error while deleting FAQ item.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="glass-card flex flex-col justify-between gap-4 rounded-3xl p-6 sm:flex-row sm:items-center">
        <div>
          <h1 className="theme-text-primary text-xl font-extrabold">
            Reviews &amp; FAQs Manager
          </h1>
          <p className="theme-text-muted mt-0.5 text-xs font-medium">
            Manage verified Bangladeshi customer testimonials and landing page
            FAQs.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('reviews')}
            aria-pressed={activeTab === 'reviews'}
            className={`rounded-full px-4 py-2 text-xs font-bold transition-transform duration-150 active:scale-[0.97] ${
              activeTab === 'reviews'
                ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm'
                : 'glass-inset theme-text-secondary'
            }`}
          >
            Reviews ({reviews.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('faqs')}
            aria-pressed={activeTab === 'faqs'}
            className={`rounded-full px-4 py-2 text-xs font-bold transition-transform duration-150 active:scale-[0.97] ${
              activeTab === 'faqs'
                ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm'
                : 'glass-inset theme-text-secondary'
            }`}
          >
            FAQs ({faqs.length})
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="glass-card flex items-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold text-rose-500 ring-1 ring-rose-500/30"
        >
          <span>{error}</span>
        </div>
      )}

      {status && (
        <div
          role="status"
          className="glass-card flex items-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold text-emerald-500 ring-1 ring-emerald-500/30"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{status}</span>
        </div>
      )}

      {activeTab === 'reviews' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveReview}
            className="glass-card space-y-4 rounded-3xl p-6 lg:col-span-5"
          >
            <h2 className="theme-text-primary text-base font-extrabold">
              {revId ? 'Edit Customer Review' : 'Add Customer Review'}
            </h2>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="rev-name"
                  className="theme-text-primary block text-xs font-bold"
                >
                  Customer Name *
                </label>
                <input
                  id="rev-name"
                  required
                  value={revName}
                  onChange={(e) => setRevName(e.target.value)}
                  placeholder="e.g. Sabbir H."
                  className="glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-3 text-xs font-medium"
                />
              </div>

              <div>
                <label
                  htmlFor="rev-city"
                  className="theme-text-primary block text-xs font-bold"
                >
                  City
                </label>
                <input
                  id="rev-city"
                  value={revCity}
                  onChange={(e) => setRevCity(e.target.value)}
                  placeholder="Dhaka"
                  className="glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-3 text-xs font-medium"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label
                  htmlFor="rev-plan"
                  className="theme-text-primary block text-xs font-bold"
                >
                  Purchased Plan Tag *
                </label>
                <input
                  id="rev-plan"
                  required
                  value={revPlanTag}
                  onChange={(e) => setRevPlanTag(e.target.value)}
                  placeholder="Netflix Premium • 3 Months"
                  className="glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-3 text-xs font-medium"
                />
              </div>
              <div>
                <label
                  htmlFor="rev-rating"
                  className="theme-text-primary block text-xs font-bold"
                >
                  Rating
                </label>
                <select
                  id="rev-rating"
                  value={revRating}
                  onChange={(e) =>
                    setRevRating(Number(e.target.value) === 4 ? 4 : 5)
                  }
                  className="glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-2 text-xs font-bold"
                >
                  <option value={5} className="bg-[Canvas] text-[CanvasText]">
                    5 Stars
                  </option>
                  <option value={4} className="bg-[Canvas] text-[CanvasText]">
                    4 Stars
                  </option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="rev-comment"
                className="theme-text-primary block text-xs font-bold"
              >
                Review Text *
              </label>
              <textarea
                id="rev-comment"
                required
                rows={3}
                value={revComment}
                onChange={(e) => setRevComment(e.target.value)}
                placeholder="Write verified buyer feedback..."
                className="glass-inset theme-text-primary mt-1 w-full rounded-xl p-3 text-xs font-medium"
              />
            </div>

            <label className="theme-text-primary flex items-center gap-2 text-xs font-bold">
              <input
                type="checkbox"
                checked={revVerified}
                onChange={(e) => setRevVerified(e.target.checked)}
              />
              Verified Buyer Badge
            </label>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={savingReview}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 py-2.5 text-xs font-bold text-white shadow-md transition-transform duration-150 active:scale-[0.97] disabled:opacity-60"
              >
                {savingReview ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {savingReview
                    ? 'Saving...'
                    : revId
                      ? 'Update Review'
                      : 'Add Review'}
                </span>
              </button>
              {revId && (
                <button
                  type="button"
                  onClick={resetReviewForm}
                  className="glass-pill theme-text-secondary rounded-full px-4 py-2.5 text-xs font-bold transition-transform duration-150 active:scale-[0.97]"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="space-y-3 lg:col-span-7">
            {reviews.map((rev) => (
              <article
                key={rev.id}
                className="glass-card flex items-start justify-between gap-4 rounded-3xl p-5"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="theme-text-primary text-sm font-extrabold">
                      {rev.customer_name}
                    </span>
                    <span className="theme-text-muted text-xs">
                      ({rev.city}, BD)
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-amber-400">
                      <Star
                        className="h-3.5 w-3.5 fill-amber-400"
                        aria-hidden="true"
                      />
                      <span className="text-xs font-bold">{rev.rating}</span>
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        rev.verified
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : 'bg-slate-400/15 text-slate-400'
                      }`}
                    >
                      {rev.verified ? 'Verified' : 'Standard'}
                    </span>
                  </div>
                  <p className="theme-text-secondary text-xs font-medium leading-relaxed">
                    &ldquo;{rev.comment}&rdquo;
                  </p>
                  <span className="theme-chip inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold">
                    {rev.plan_tag}
                  </span>
                </div>

                <div className="flex shrink-0 gap-1.5">
                  <button
                    type="button"
                    aria-label={`Edit review by ${rev.customer_name}`}
                    onClick={() => {
                      setRevId(rev.id);
                      setRevName(rev.customer_name);
                      setRevCity(rev.city);
                      setRevPlanTag(rev.plan_tag);
                      setRevRating(rev.rating);
                      setRevComment(rev.comment);
                      setRevVerified(rev.verified);
                    }}
                    className="glass-pill theme-text-primary flex h-8 w-8 items-center justify-center rounded-full"
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete review by ${rev.customer_name}`}
                    onClick={() => handleDeleteReview(rev.id)}
                    className="glass-inset flex h-8 w-8 items-center justify-center rounded-full text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveFaq}
            className="glass-card space-y-4 rounded-3xl p-6 lg:col-span-5"
          >
            <h2 className="theme-text-primary text-base font-extrabold">
              {faqId ? 'Edit FAQ Item' : 'Add FAQ Item'}
            </h2>

            <div>
              <label
                htmlFor="faq-question"
                className="theme-text-primary block text-xs font-bold"
              >
                Question *
              </label>
              <input
                id="faq-question"
                required
                value={faqQuestion}
                onChange={(e) => setFaqQuestion(e.target.value)}
                placeholder="e.g. How fast is bKash delivery?"
                className="glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-3 text-xs font-medium"
              />
            </div>

            <div>
              <label
                htmlFor="faq-answer"
                className="theme-text-primary block text-xs font-bold"
              >
                Answer *
              </label>
              <textarea
                id="faq-answer"
                required
                rows={4}
                value={faqAnswer}
                onChange={(e) => setFaqAnswer(e.target.value)}
                placeholder="Write a clear answer..."
                className="glass-inset theme-text-primary mt-1 w-full rounded-xl p-3 text-xs font-medium"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <label
                  htmlFor="faq-order"
                  className="theme-text-primary block text-xs font-bold"
                >
                  Order
                </label>
                <input
                  id="faq-order"
                  type="number"
                  min={1}
                  value={faqOrder}
                  onChange={(e) => setFaqOrder(Number(e.target.value) || 1)}
                  className="glass-inset theme-text-primary mt-1 h-9 w-20 rounded-xl px-3 text-xs font-bold"
                />
              </div>
              <label className="theme-text-primary flex items-center gap-2 pt-4 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={faqActive}
                  onChange={(e) => setFaqActive(e.target.checked)}
                />
                Visible on storefront
              </label>
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={savingFaq}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 py-2.5 text-xs font-bold text-white shadow-md transition-transform duration-150 active:scale-[0.97] disabled:opacity-60"
              >
                {savingFaq ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {savingFaq ? 'Saving...' : faqId ? 'Update FAQ' : 'Add FAQ'}
                </span>
              </button>
              {faqId && (
                <button
                  type="button"
                  onClick={resetFaqForm}
                  className="glass-pill theme-text-secondary rounded-full px-4 py-2.5 text-xs font-bold transition-transform duration-150 active:scale-[0.97]"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="space-y-3 lg:col-span-7">
            {faqs.map((faq, idx) => (
              <article
                key={faq.id}
                className="glass-card flex items-start justify-between gap-4 rounded-3xl p-5"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="theme-chip rounded-full px-2 py-0.5 text-[10px] font-bold">
                      #{faq.sort_order}
                    </span>
                    <h3 className="theme-text-primary text-sm font-extrabold">
                      {faq.question}
                    </h3>
                  </div>
                  <p className="theme-text-secondary text-xs font-medium leading-relaxed">
                    {faq.answer}
                  </p>
                </div>

                <div className="flex shrink-0 gap-1.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    aria-label={`Move FAQ ${faq.question} up`}
                    onClick={() => void moveFaq(idx, -1)}
                    className="glass-inset theme-text-secondary flex h-8 w-8 items-center justify-center rounded-full disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === faqs.length - 1}
                    aria-label={`Move FAQ ${faq.question} down`}
                    onClick={() => void moveFaq(idx, 1)}
                    className="glass-inset theme-text-secondary flex h-8 w-8 items-center justify-center rounded-full disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Edit FAQ ${faq.question}`}
                    onClick={() => {
                      setFaqId(faq.id);
                      setFaqQuestion(faq.question);
                      setFaqAnswer(faq.answer);
                      setFaqOrder(faq.sort_order);
                      setFaqActive(faq.is_active);
                    }}
                    className="glass-pill theme-text-primary flex h-8 w-8 items-center justify-center rounded-full"
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete FAQ ${faq.question}`}
                    onClick={() => handleDeleteFaq(faq.id)}
                    className="glass-inset flex h-8 w-8 items-center justify-center rounded-full text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
