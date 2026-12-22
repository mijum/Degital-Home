import type { Metadata } from 'next';
import { LegalPage } from '@/components/legal/LegalPage';

export const metadata: Metadata = {
  title: 'Privacy Policy | Digital Home Bangladesh',
  description: 'What personal data Digital Home collects, why, and how to delete it.',
  alternates: { canonical: '/privacy' },
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      updated="22 December 2026"
      intro="This page explains what we store about you when you use Digital Home, why we need it, and how to have it removed."
      sections={[
        {
          heading: 'What we collect',
          points: [
            'Your account: name, email address, WhatsApp number (optional) and password. The password is stored scrambled, so we cannot read it.',
            'Your orders: name, email, WhatsApp number, the plans you bought, the amount, the bKash or Nagad number you paid from and the payment’s transaction ID.',
            'For security: your IP address is used to stop repeated login attempts and abuse. Failed logins and password changes are logged with the IP address and a shortened email address (like na***@example.com), and deleted after 30 days.',
          ],
        },
        {
          heading: 'Why we need it',
          points: [
            'To check your payment and deliver your plan by WhatsApp or email.',
            'To show you your orders and handle warranty requests.',
            'To protect accounts and the shop from misuse.',
          ],
        },
        {
          heading: 'What we never ask for',
          points: [
            'Your bKash or Nagad PIN or one-time code. Never share them with anybody, including somebody who says they work for us.',
            'Card details. This website does not take card payments.',
          ],
        },
        {
          heading: 'Cookies and tracking',
          points: [
            'We set one cookie to keep you signed in. Your browser also remembers your cart and your chosen theme.',
            'We do not use advertising or analytics trackers.',
            'When you sign up, or after several failed logins, a “confirm you are human” check by Cloudflare may run to keep out bots.',
          ],
        },
        {
          heading: 'Who can see your data',
          points: [
            'Our own team, and the companies that host our website and database on our behalf.',
            'We do not sell your data.',
            'If you contact us on WhatsApp, Telegram or Facebook, their own privacy rules apply there too.',
          ],
        },
        {
          heading: 'Deleting your data',
          points: [
            'Open My Account and choose “Delete my account”. This removes your login, and clears your name, email and phone numbers from your orders.',
            'We keep the order number, plan, amount and payment ID for our records. Copies in backups remain until those backups are replaced.',
            'To see or correct your data, message us on WhatsApp. The link is at the bottom of every page.',
          ],
        },
      ]}
    />
  );
}
