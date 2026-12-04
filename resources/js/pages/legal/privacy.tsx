import { Head, Link } from '@inertiajs/react';
import { Fill, MarketingShell } from '../../components/marketing';

/**
 * Privacy Policy. Keep it true to how the app works: when a change affects what is collected or shared
 * (docs/SERVICES.md, CLAUDE.md privacy rules), update this page in the same change.
 * Bracketed, highlighted items are for the owner to fill in. Draft: have it reviewed before relying on it.
 */
export default function Privacy() {
    return (
        <MarketingShell>
            <Head title="Privacy Policy">
                <meta name="description" content="How Merrymile collects, uses and protects your information." />
            </Head>
            <main className="legal">
                <h1>Privacy Policy</h1>
                <p className="muted">
                    Last updated: <Fill>date</Fill>
                </p>

                <div className="legal-sum">
                    <b>The short version</b>
                    <ul>
                        <li>Merrymile is free. We don’t sell your personal information, and we don’t show ads.</li>
                        <li>We use what you and your group enter to run your trips, and only the people on a trip see it, according to their role.</li>
                        <li>Passport numbers and medical notes are encrypted. Trip Admins never see passport numbers.</li>
                        <li>When you look for a hotel through Merrymile, booking sites receive only the place, dates and number of guests, never your name or contact details.</li>
                        <li>
                            You can delete your account at any time from your Account page, and ask us to see or correct your information: <Fill>privacy@yourdomain.com</Fill>.
                        </li>
                    </ul>
                </div>

                <h2>1. Who we are</h2>
                <p>
                    Merrymile (“we”, “us”) is a group trip planner operated by <Fill>company legal name</Fill>, <Fill>postal address</Fill>. We are responsible for the personal information described in
                    this policy. Contact us at <Fill>privacy@yourdomain.com</Fill>.
                </p>

                <h2>2. What we collect</h2>
                <h3>Your account</h3>
                <p>Your name, email address and password (stored only as a secure hash), and your settings such as theme and email preferences.</p>
                <h3>Traveler profiles</h3>
                <p>
                    Profiles for you and for people you travel with, which you or another organizer may add. A profile can hold: full name, date of birth, gender, nationality, home city and airport,
                    passport expiry date, interests, dietary, mobility, allergy and health needs, and payment details such as a Venmo or PayPal username. Optionally, a passport number and medical notes,
                    both encrypted.
                </p>
                <h3>Trip information</h3>
                <p>
                    Trip names, dates and places, the itinerary and activities, stays and room assignments, flight numbers and times, shared expenses and payments between travelers, chat messages, poll
                    votes, and the email addresses you send invites to.
                </p>
                <h3>Information collected automatically</h3>
                <p>
                    When you sign in we keep a session record with your IP address and browser type, so you stay signed in and we can protect your account. We log certain sensitive actions (such as role
                    changes, passport reveals and viewing medical information) to keep an audit trail. We count clicks on hotel booking links per trip, without recording who clicked.
                </p>

                <h2>3. How we use it</h2>
                <ul>
                    <li>To run Merrymile: create and share trips, show each person what their role allows, work out who owes whom, and send invites and password resets.</li>
                    <li>To suggest activities and plans that fit your group.</li>
                    <li>To keep Merrymile secure, prevent abuse and fix problems.</li>
                    <li>To understand which features are used, so we can improve them.</li>
                </ul>
                <p>
                    If you are in the European Economic Area or the UK, our legal bases are: performing our contract with you (running the service), our legitimate interests (security, improving
                    Merrymile), and your consent where required. Health information (allergies, mobility and medical needs, medical notes) is saved only with explicit consent, given by ticking a box
                    when it is added, by the traveler or by the parent, guardian or organizer who manages their profile with their permission. It is used only to plan trips. You can withdraw consent at
                    any time by removing those details.
                </p>

                <h2>4. Who can see your information</h2>
                <p>Information about a trip is shown only to people on that trip, according to their role:</p>
                <ul>
                    <li>
                        <b>Trip Admins and Planners</b> manage the plan. Trip Admins never see passport numbers.
                    </li>
                    <li>
                        <b>Travelers</b> see the plan, the group and shared costs.
                    </li>
                    <li>
                        <b>Viewers</b> (for example, family following along) see the itinerary only, without anyone’s personal details or money.
                    </li>
                    <li>A person’s payment details are shown only to someone who owes them a payment.</li>
                    <li>Medical notes are shown only to the traveler and the people who look after them, and each view is logged.</li>
                </ul>

                <h2>5. Services we use</h2>
                <p>We share the minimum needed with these providers, who process it on our behalf or provide part of the service:</p>
                <ul>
                    <li>
                        <b>Hosting</b> (Laravel Cloud): stores and runs Merrymile. Region: <Fill>hosting region</Fill>.
                    </li>
                    <li>
                        <b>AI suggestions</b> (Anthropic): receives places, dates, interests, ages and short need labels to suggest activities. Never names, contact details, passport numbers or medical
                        notes. To show what travelers say about a suggested activity, it searches the web for that activity and place only, and we show short
                        quotes from public reviews with a link to each source.
                    </li>
                    <li>
                        <b>Flight information</b> (such as AeroDataBox or AirLabs): receives a flight number and date only.
                    </li>
                    <li>
                        <b>Email delivery</b> (such as Postmark): receives the recipient’s email address and the message, to deliver invites and password resets.
                    </li>
                    <li>
                        <b>Fonts</b> (Google Fonts): your browser loads our fonts from Google, which sees your IP address.
                    </li>
                    <li>
                        <b>Sign-in with Google or Microsoft</b>, if you choose it: we receive your name and email from them.
                    </li>
                </ul>

                <h2>6. Hotel booking links and how Merrymile stays free</h2>
                <p>
                    When you choose “Compare and book”, Merrymile sends you to a booking site through our partner Stay22 (which works with sites such as Booking.com, Expedia, Hotels.com and Vrbo). The link
                    includes only the destination, your dates, the number of adults and children, and children’s ages, so prices are accurate. It never includes names or contact details. If you book, the
                    booking site may pay us a commission at no extra cost to you. Once you are on Stay22 or a booking site, their own privacy policies and cookies apply.
                </p>
                <p>
                    Merrymile never handles money between travelers. “Pay with” buttons open apps such as Venmo, PayPal, Zelle, Cash App, Revolut or Wise, whose own terms and privacy policies apply.
                </p>

                <h2>7. Cookies</h2>
                <p>
                    We use only the cookies needed to run Merrymile: a session cookie to keep you signed in, a security cookie that protects forms, and an optional “keep me signed in” cookie. We don’t use
                    advertising or tracking cookies.
                </p>

                <h2>8. How long we keep it</h2>
                <p>
                    We keep your information while your account is active. Trips stay available to their members until a Trip Admin deletes them. You can delete your account at any time on your Account
                    page; if you ask us by email instead, we do it within <Fill>30 days</Fill>. Deleting your account removes your account, your traveler profile and trips that only you are on, straight
                    away. Trips you share with others carry on without you: so the group’s rooms and shared costs still add up, your place in them stays as “Former traveler”, with your name and every
                    other personal detail removed. Messages you posted stay visible to the group as “Former member”. People you added to a shared trip (for example, your children) stay on it, managed
                    by that trip’s Admin, without passport numbers or medical notes. Backups are overwritten within <Fill>30 days</Fill>. We keep something longer only where the law requires it.
                </p>

                <h2>9. Your rights and choices</h2>
                <p>
                    You can update your profile and traveler details at any time in Merrymile, and delete your account on your Account page. You can also ask us to give you a copy of your information,
                    correct it, delete it, or stop or limit how we use it,
                    by emailing <Fill>privacy@yourdomain.com</Fill>. We will respond within <Fill>30 days</Fill>. Depending on where you live (for example, in the EU, UK or California), you may have further
                    rights, including the right to complain to your data protection authority. We do not sell or “share” personal information for cross-context behavioral advertising.
                </p>

                <h2>10. Children</h2>
                <p>
                    Merrymile accounts are for adults (<Fill>18</Fill> or older). Children can be included in a trip only as traveler profiles managed by a linked parent or guardian, who is responsible for the
                    information they add. Children don’t get their own login. If you believe a child’s information was added without permission, contact us and we will remove it.
                </p>

                <h2>11. Adding information about other people</h2>
                <p>If you add someone else to a trip (for example, a family member or friend), please make sure they are happy for you to do so and know they can contact us about their information.</p>

                <h2>12. Security</h2>
                <p>
                    We use encrypted connections, store passwords as secure hashes, encrypt passport numbers and medical notes, limit access by role, and log sensitive actions. No system is perfectly
                    secure, so please use a strong password and tell us if you notice anything wrong.
                </p>

                <h2>13. International transfers</h2>
                <p>
                    Our providers may process information in countries other than yours, including the United States. Where required, we rely on safeguards such as the European Commission’s standard
                    contractual clauses.
                </p>

                <h2>14. Changes to this policy</h2>
                <p>We will post any changes here and update the date at the top. If a change is significant, we will tell you in Merrymile or by email.</p>

                <h2>15. Contact</h2>
                <p>
                    Questions or requests: <Fill>privacy@yourdomain.com</Fill>, or write to <Fill>company legal name</Fill>, <Fill>postal address</Fill>.
                </p>
                <p className="sm muted">
                    See also our <Link href="/terms">Terms of Service</Link>.
                </p>
            </main>
        </MarketingShell>
    );
}
