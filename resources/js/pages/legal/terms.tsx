import { Head, Link } from '@inertiajs/react';
import { Fill, MarketingShell } from '../../components/marketing';

/**
 * Terms of Service. Bracketed, highlighted items are for the owner to fill in.
 * Draft: have it reviewed before relying on it.
 */
export default function Terms() {
    return (
        <MarketingShell>
            <Head title="Terms of Service">
                <meta name="description" content="The terms for using Merrymile, the free group trip planner." />
            </Head>
            <main className="legal">
                <h1>Terms of Service</h1>
                <p className="muted">
                    Last updated: <Fill>date</Fill>
                </p>

                <div className="legal-sum">
                    <b>The short version</b>
                    <ul>
                        <li>Merrymile is free to use. We earn a commission when you book a stay through our links.</li>
                        <li>Your trip content is yours. Only add other people’s details if they are happy for you to.</li>
                        <li>Bookings are between you and the booking site. Payments between travelers are between you and them.</li>
                        <li>Suggestions, flight times and cost splits are helpful estimates: always check the important things yourself.</li>
                    </ul>
                </div>

                <h2>1. About these terms</h2>
                <p>
                    These terms are an agreement between you and <Fill>company legal name</Fill> (“Merrymile”, “we”, “us”). By creating an account or using Merrymile, you agree to them and to our{' '}
                    <Link href="/privacy">Privacy Policy</Link>. If you don’t agree, please don’t use Merrymile.
                </p>

                <h2>2. A free service</h2>
                <p>
                    Merrymile is free for travelers. We don’t charge for accounts or trips. We may earn a commission from partners when you book through links in Merrymile, at no extra cost to you. If we ever
                    offer paid features, we will tell you clearly before you are charged anything.
                </p>

                <h2>3. Who can use Merrymile</h2>
                <p>
                    You must be at least <Fill>18</Fill> years old to create an account. Children can be included on a trip only as traveler profiles managed by a parent or guardian, who accepts these terms
                    on their behalf.
                </p>

                <h2>4. Your account</h2>
                <p>
                    Give us accurate information, keep your password safe, and don’t share your account. You are responsible for what happens under your account. Tell us at <Fill>support@yourdomain.com</Fill>{' '}
                    if you think someone else has used it.
                </p>

                <h2>5. Trips, roles and invites</h2>
                <p>
                    The person who creates a trip is its Trip Admin. Trip Admins can invite people, choose their roles (such as Planner, Traveler or Viewer), and remove them. Each role sees and can change
                    different things. When you invite someone, you share the trip with them according to the role you choose.
                </p>

                <h2>6. Your content</h2>
                <p>
                    You keep ownership of everything you add to Merrymile: plans, notes, messages, photos and other details (“your content”). You give us permission to store, copy and display your content only
                    as needed to run Merrymile for you and the people on your trips. This permission ends when your content is deleted, except for copies kept for a short time in backups or as required by
                    law.
                </p>

                <h2>7. Information about other people</h2>
                <p>
                    When you add someone else to a trip, such as a family member or friend, you confirm that you are allowed to share their details and that they are happy for you to. Parents and guardians
                    are responsible for the information they add about children. Only add passport numbers and medical notes when it is really needed for the trip.
                </p>

                <h2>8. Acceptable use</h2>
                <p>Please don’t:</p>
                <ul>
                    <li>break the law, or use Merrymile to harass, threaten or harm anyone;</li>
                    <li>add content you don’t have the right to share, or that is hateful, sexually explicit or misleading;</li>
                    <li>try to access trips, accounts or information you were not invited to;</li>
                    <li>interfere with Merrymile, overload it, probe it for weaknesses, or scrape it with automated tools;</li>
                    <li>use Merrymile to send spam or unsolicited invites.</li>
                </ul>

                <h2>9. Hotel and travel bookings</h2>
                <p>
                    Merrymile helps you find places to stay through partners such as Stay22, Booking.com, Expedia, Hotels.com and Vrbo. When you book, your contract is with that booking site or provider, not
                    with Merrymile. Their prices, availability, terms, cancellation rules and privacy policies apply. Prices and availability can change, and we don’t guarantee them. Merrymile may earn a
                    commission on bookings made through our links.
                </p>

                <h2>10. Money between travelers</h2>
                <p>
                    Merrymile helps your group keep track of shared costs and work out who owes whom. It never holds, sends or receives money. “Pay with” buttons only open apps such as Venmo, PayPal or Zelle,
                    and any payment is between you and the person you pay, under that app’s terms. Expense totals and splits are a convenience: please check them before you pay.
                </p>

                <h2>11. Suggestions, flight times and other information</h2>
                <p>
                    Some features use automated tools and outside sources, such as AI suggestions for activities and live flight status. This information may be incomplete, out of date or wrong. Always check
                    opening times, prices, flight details, safety, accessibility and dietary needs with the provider. You are responsible for your own travel documents, visas, vaccinations and insurance.
                </p>

                <h2>12. Changes to Merrymile</h2>
                <p>
                    We are always improving Merrymile, so features may change, be added or be removed. We try to keep Merrymile available, but we can’t promise it will always work without interruption or that
                    no information will ever be lost. Please keep your own copies of important booking confirmations and documents.
                </p>

                <h2>13. Ending your use</h2>
                <p>
                    You can stop using Merrymile at any time and delete your account on your Account page (or ask us at <Fill>support@yourdomain.com</Fill>). If you are the only Trip Admin of a trip shared
                    with others, make someone else Trip Admin first, so the group keeps its trip. Our <Link href="/privacy">Privacy Policy</Link> explains what stays on shared trips. We may suspend or close
                    an account that breaks these terms or puts other people or Merrymile at risk. Where reasonable, we will tell you first and explain why.
                </p>

                <h2>14. Disclaimers</h2>
                <p>
                    Merrymile is provided “as is” and “as available”. To the extent the law allows, we make no promises beyond those in these terms, including about fitness for a particular purpose,
                    accuracy or availability. Nothing in these terms limits rights you have under consumer protection laws that cannot be waived.
                </p>

                <h2>15. Limitation of liability</h2>
                <p>
                    To the extent the law allows, Merrymile is not liable for indirect or consequential losses, such as missed flights, lost bookings, or lost profits, or for the acts of booking sites, payment
                    apps, other travelers or other third parties. Because Merrymile is free, our total liability to you for any claim is limited to <Fill>USD 100</Fill>. We do not exclude liability for death or
                    personal injury caused by our negligence, for fraud, or for anything else that cannot be limited by law.
                </p>

                <h2>16. Indemnity</h2>
                <p>
                    If you break these terms or the law, or add information about other people without their permission, and that leads to a claim against us, you agree to cover our reasonable costs of that
                    claim, to the extent the law allows.
                </p>

                <h2>17. Governing law and disputes</h2>
                <p>
                    These terms are governed by the laws of <Fill>state and country</Fill>. Before starting any formal dispute, please contact us so we can try to resolve it. Any dispute will be handled by the
                    courts of <Fill>city, state</Fill>, unless the law where you live gives you the right to bring it in your local courts.
                </p>

                <h2>18. Changes to these terms</h2>
                <p>
                    We may update these terms from time to time. We will post the new version here and update the date at the top. If a change is significant, we will tell you in Merrymile or by email before
                    it takes effect. If you keep using Merrymile after that, you accept the new terms.
                </p>

                <h2>19. Contact</h2>
                <p>
                    Questions about these terms: <Fill>support@yourdomain.com</Fill>, or write to <Fill>company legal name</Fill>, <Fill>postal address</Fill>.
                </p>
                <p className="sm muted">
                    See also our <Link href="/privacy">Privacy Policy</Link>.
                </p>
            </main>
        </MarketingShell>
    );
}
