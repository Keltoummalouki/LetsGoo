import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal-page";
import { legal, legalReady } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Terms of use — LetsGoo",
  description: "The rules for using LetsGoo, posting reviews and keeping an account.",
  ...(!legalReady && { robots: { index: false } }),
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of use"
      intro="By using LetsGoo you agree to these terms. They are short on purpose."
    >
      <h2>What LetsGoo does</h2>
      <p>
        LetsGoo is a free guide to places, activities and deals in Casablanca. It is run by{" "}
        {legal.operator || "its operator (to be confirmed)"}. You can book some places here, but we
        are not the venues we list. Any visit or purchase is between you and the venue.
      </p>

      <h2>Check before you go</h2>
      <p>
        Prices, opening hours, transport and offers change. Each place page says when its details
        were last reviewed, or that they have not been. Confirm anything important with the venue.
        Some photos are illustrative.
      </p>

      <h2>Premium places</h2>
      <p>
        Some businesses pay us for premium. Their places carry a “Premium” badge and come first in
        the recommended order when you explore. Premium does not change reviews or ratings, or any
        other order you choose, such as price.
      </p>

      <h2>Bookings</h2>
      <ul>
        <li>
          A booking is confirmed as soon as you see your code. You pay the venue when you arrive, at
          the price shown when you booked. LetsGoo does not take the payment.
        </li>
        <li>
          If you can’t come, cancel before the start on your{" "}
          <Link href="/account">account page</Link>, so someone else can. It’s free.
        </li>
        <li>The venue can cancel too, and has to give a reason. We email it to you.</li>
        <li>Do not book times that you don’t plan to use.</li>
      </ul>

      <h2>Tickets and passes</h2>
      <ul>
        <li>
          Your ticket lets your group in once. Anyone who has its link or QR code can show it, so
          only share it with people you trust.
        </li>
        <li>
          You pay for a pass at the venue. The venue then starts it, and its days count from then.
          You can cancel it free of charge until you pay.
        </li>
        <li>
          The venue sells the pass and must honour it. It can cancel one, and has to give a reason.
          Any refund is between you and the venue.
        </li>
      </ul>

      <h2>Your account</h2>
      <ul>
        <li>Use an email address that belongs to you.</li>
        <li>Keep your password to yourself.</li>
        <li>
          You can <Link href="/account">delete your account</Link> at any time. This also deletes
          your saved places and reviews, and cancels your bookings and the passes you haven’t paid
          for.
        </li>
      </ul>

      <h2>Reviews</h2>
      <p>Reviews are the opinions of the people who write them. When you post one:</p>
      <ul>
        <li>describe a visit you really made, honestly;</li>
        <li>
          do not post insults, threats, hate, advertising, anything illegal, or other people’s
          private information;
        </li>
        <li>do not review your own business or a competitor’s.</li>
      </ul>
      <p>
        Your review stays yours. You allow LetsGoo to display it on the site until you or we delete
        it. We can remove reviews that break these rules and suspend accounts that keep breaking
        them.
      </p>

      <h2>If you manage a place</h2>
      <ul>
        <li>Only ask to manage a place that you own or are allowed to represent.</li>
        <li>
          Keep its information true and up to date, and only add photos that you have the right to
          use.
        </li>
        <li>
          Your changes appear straight away. We may correct or remove them, and we decide the name,
          category and position of each page.
        </li>
        <li>
          Honour the bookings you receive and the passes you sell, at the price shown. If you can’t,
          cancel as early as possible and say why.
        </li>
        <li>Use the names and phone numbers of your guests only for their booking or pass.</li>
        <li>If you break these rules, we can stop you managing the page or hide it.</li>
      </ul>

      <h2>Fair use of the site</h2>
      <p>
        Do not try to break into the site, disrupt it, or access other people’s accounts or data.
        Photos belong to their authors and keep their own licences.
      </p>

      <h2>Our responsibility</h2>
      <p>
        We work to keep LetsGoo accurate and available, but cannot promise that it always will be.
        Nothing here removes rights that the law gives you.
      </p>

      <h2>Your data</h2>
      <p>
        The <Link href="/privacy">privacy page</Link> is part of these terms. It explains what
        personal data we use and your rights under law 09-08.
      </p>

      <h2>Changes and law</h2>
      <p>
        If we change these terms, we will update this page and its date. Moroccan law applies.
        {legal.contactEmail && (
          <>
            {" "}
            Questions? <a href={`mailto:${legal.contactEmail}`}>{legal.contactEmail}</a>
          </>
        )}
      </p>
    </LegalPage>
  );
}
