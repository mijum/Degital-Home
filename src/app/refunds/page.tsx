import type { Metadata } from 'next';
import { LegalPage } from '@/components/legal/LegalPage';

export const metadata: Metadata = {
  title: 'Refunds & Warranty | Digital Home Bangladesh',
  description: 'How the replacement warranty works and how to ask for a refund.',
  alternates: { canonical: '/refunds' },
};

export default function RefundsPage() {
  return (
    <LegalPage
      title="Refunds & Warranty"
      updated="22 December 2026"
      intro="What we do when something is wrong with your plan or your payment."
      sections={[
        {
          heading: 'Replacement warranty',
          points: [
            'Every plan is covered for the whole duration you bought.',
            'If your plan stops working in that time, for example because of a login reset, a household prompt or a slot problem, we fix or replace it for free.',
          ],
        },
        {
          heading: 'Refund requests',
          points: [
            'Message us if you paid but did not receive your plan, paid twice, paid the wrong amount, or if we could not fix or replace a plan.',
            'We look at every request individually and answer on WhatsApp or by email.',
            'Nothing here takes away rights you have under the law of Bangladesh.',
          ],
        },
        {
          heading: 'How to contact us',
          points: [
            'Message us on WhatsApp or Telegram. The links are at the bottom of every page.',
            'Include your order number and the transaction ID of your payment. Never send your PIN or a one-time code.',
          ],
        },
      ]}
    />
  );
}
