import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal-page";
import { legal, legalReady } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Privacy — LetsGoo",
  description:
    "What personal data LetsGoo collects, why, who receives it, and how to see, correct or delete yours.",
  ...(!legalReady && { robots: { index: false } }),
};
const tbc = "to be confirmed";

export default function PrivacyPage() {
  const contact = legal.contactEmail ? (
    <a href={`mailto:${legal.contactEmail}`}>{legal.contactEmail}</a>
  ) : (
    <>our contact address ({tbc})</>
  );
  return (
    <LegalPage
      title="Your privacy"
      intro="You can browse LetsGoo without an account. If you create one, this is what we keep and what you can do about it."
    >
      <h2>Who is responsible</h2>
      <p>
        LetsGoo is run by {legal.operator || `its operator (${tbc})`}, who decides how your personal
        data is used. For anything about your data, write to {contact}.
      </p>
      <p>
        This processing is covered by Moroccan law no. 09-08 on the protection of individuals with
        regard to the processing of personal data. CNDP receipt: {legal.cndpReceipt || tbc}.
      </p>

      <h2>What we collect, and why</h2>
      <ul>
        <li>
          <strong>Your account:</strong> your name if you give it, your email address and your
          password, to greet you, sign you in, confirm your address and reset your password. The
          password is stored only in scrambled (hashed) form. We also record when you joined, when
          you last signed in, which version of the terms you accepted, and the IP address and
          browser of your sign-in sessions, for security.
        </li>
        <li>
          <strong>Google sign-in, if you use it:</strong> Google sends us your email address, name,
          profile photo address and Google account number. We use them to sign you in and greet you
          by name. We never see your Google password.
        </li>
        <li>
          <strong>Saved places:</strong> the places you save, to show you your list.
        </li>
        <li>
          <strong>Reviews:</strong> your rating, text, date and the public name you choose, to help
          other visitors. Our team checks each review before it appears.
        </li>
        <li>
          <strong>Reports and limits:</strong> if you report a review, which one and why, so our
          team can look at it. We also note when you send reviews, reports, business requests,
          photos, bookings and passes, to stop spam. Those notes are deleted when you next post
          after a day has passed, or with your account.
        </li>
        <li>
          <strong>Bookings:</strong> what you book, when and for how many people, with the name,
          phone number and note you give, so the venue can welcome you and reach you. If a venue
          adds a booking for you, it may enter your name and phone number.
        </li>
        <li>
          <strong>Tickets and passes:</strong> the pass you take, with the name and phone number you
          give, and when each ticket or pass is used at the entrance, so it can’t be used more than
          it should.
        </li>
        <li>
          <strong>Managing a place:</strong> if you sign up as a business owner, your business name
          and phone number. If you ask to manage a place, your business name, phone number, email
          address, what you tell us to show that you run it, and our answer. For a new place, also
          the profile you complete: its type, address, photos, hours, prices and, if you give them,
          its phone number, email address and social pages. If your business is premium, until when,
          what was paid and which administrator noted it. We use them to check your request, to make
          the page and to reach you about it.
        </li>
        <li>
          <strong>Venue contacts:</strong> names, email addresses, phone numbers and notes about
          people who run listed places, to keep listings correct. Only administrators can see them.
          Businesses also see their own details, without our notes.
        </li>
        <li>
          <strong>Page visits:</strong> how many people look at each place, to show its business. To
          count you only once a day, we turn your IP address and the kind of browser you use into a
          code. It differs for every place and every day, we never link it to your account, and we
          delete it the next day. Only the daily totals stay.
        </li>
        <li>
          <strong>Technical logs:</strong> our hosts receive your IP address and browser details
          when a page loads, to deliver the site and keep it secure.
        </li>
      </ul>
      <p>
        An email address, with a password or a Google account, is required to open an account.
        Without one you can still browse, but not save places or post reviews. Everything else is
        optional.
      </p>
      <p>
        We use account data to provide the account you asked for. We do not sell personal data, show
        targeted advertising, use other companies’ analytics trackers or send marketing emails.
      </p>

      <h2>What other people can see</h2>
      <p>
        Reviews are public once our team has approved them. Before that, only you and our
        administrators can see them. Anyone can then read your rating, text, date and public name,
        or “Anonymous visitor” if you leave the name blank. Who reported a review is only visible to
        administrators. Your account is never shown with a review. Your email address is never
        published. What you add to the page of a place you manage is public, including the phone
        number, email address and social pages shown there. The profile of a new place becomes
        public once our team has confirmed it. Saved places are private. A ticket or pass opens for
        anyone who has its link, so you can share it. It shows what was booked, but never your name
        or phone number.
      </p>

      <h2>Who receives data</h2>
      <ul>
        <li>
          The venue you book or take a pass from. It sees your name, phone number, note, booking or
          pass, and when you came in, but not your email address.
        </li>
        <li>LetsGoo administrators, who manage accounts, reviews and listings.</li>
        <li>
          Our database host, which stores accounts, saved places, reviews, bookings and passes.
          Storage country: {legal.dataCountry || tbc}.
        </li>
        <li>Resend, which sends our account, booking and pass emails.</li>
        <li>Vercel and Cloudflare, which deliver the website.</li>
        {process.env.NEXT_PUBLIC_SENTRY_DSN && (
          <li>
            Sentry, when something goes wrong on a page. It receives the error, the page address and
            your browser type, and sees your IP address when the report is sent. We do not send your
            name, email or account number.
          </li>
        )}
        <li>
          Google, when the map on a place page loads. Google then receives your IP address and may
          use its own cookies, under its own privacy policy. If you sign in with Google, it also
          knows that you use LetsGoo.
        </li>
        <li>
          Sites that host some photos, such as Wikimedia Commons, when a photo has to load directly
          from them. They receive your IP address.
        </li>
      </ul>
      <p>
        These companies may handle data outside Morocco. Information sent over the internet can also
        cross networks we do not control.
      </p>

      <h2>On your device</h2>
      <p>
        LetsGoo saves your sign-in session and your light or dark theme in your browser. When you
        create an account or continue with Google, it also saves the page to bring you back to, and
        ignores it after an hour. While you are at Google, it notes why you went until you return or
        close the tab. All are needed for features you choose to use. Signing out removes the
        session, and clearing your browser’s site data removes everything.
      </p>

      <h2>How long we keep it</h2>
      <p>
        We keep your account, saved places, reviews, business details and requests until you delete
        them, and reports until our team has dealt with them. Deleting your account removes all of
        these immediately. It also cancels your coming bookings and unpaid passes, and removes your
        name, phone number and note from every booking and pass. A pass you paid for still works
        with its code. The venue keeps only what was booked or bought, when it was used and for how
        much. What you added to a place’s page stays. Photos you uploaded also stay in our storage,
        even if no page uses them: write to us to have them removed. If we suspended your business,
        we keep its name, so that the suspension still counts. Copies in our database provider’s
        backups disappear when those backups expire.
      </p>

      <h2>Your rights</h2>
      <p>Under law 09-08 you can, free of charge:</p>
      <ul>
        <li>ask whether we hold data about you, and get a copy;</li>
        <li>have wrong or incomplete data corrected or erased, within ten days;</li>
        <li>object to the use of your data for legitimate reasons;</li>
        <li>refuse any marketing.</li>
      </ul>
      <p>
        You can edit or delete a review on its place page, and{" "}
        <Link href="/account">delete your account</Link> yourself at any time. For anything else,
        write to {contact}. We may need to check that the request really comes from you.
      </p>
      <p>
        If our answer does not satisfy you, you can contact the national data protection commission,
        the{" "}
        <a href="https://www.cndp.ma" target="_blank" rel="noreferrer">
          CNDP
        </a>
        .
      </p>
    </LegalPage>
  );
}
