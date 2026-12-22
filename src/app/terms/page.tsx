import type { Metadata } from 'next';
import { LegalPage } from '@/components/legal/LegalPage';

export const metadata: Metadata = {
  title: 'Terms of Service | Digital Home Bangladesh',
  description: 'The rules for ordering subscriptions from Digital Home.',
  alternates: { canonical: '/terms' },
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      updated="22 December 2026"
      intro="These are the rules for using this website and ordering from Digital Home."
      sections={[
        {
          heading: 'Your account',
          points: [
            'You need an account to order. Please give correct contact details, because we deliver to them.',
            'Keep your password to yourself. Tell us if you think somebody else has used your account.',
          ],
        },
        {
          heading: 'Orders and payment',
          points: [
            'Prices are in Bangladeshi Taka (৳). The price shown at checkout is the price you pay.',
            'You pay by bKash or Nagad and enter the transaction ID of that payment. We check it by hand before we deliver.',
            'We can cancel an order when the payment cannot be found, the amount is wrong, or the transaction ID was already used.',
            'A coupon can be used once per customer.',
          ],
        },
        {
          heading: 'Using your plan',
          points: [
            'The duration, type of access and any rules of a plan are shown on its product page. Please follow them.',
            'The rules of the service itself (for example the streaming or AI provider) apply as well.',
            'Brand names and logos belong to their owners.',
          ],
        },
        {
          heading: 'Problems',
          points: [
            'Our replacement promise is described on the Refunds & Warranty page.',
            'Nothing here takes away rights you have under the law of Bangladesh.',
            'Questions? Message us on WhatsApp. The link is at the bottom of every page.',
          ],
        },
      ]}
    />
  );
}
