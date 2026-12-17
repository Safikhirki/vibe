import { Link } from "react-router-dom";
import { Seo } from "../components/Seo";

const LAST_UPDATED = "December 17, 2026";
const CONTACT_EMAIL = "hello@vibeit.pk";

const POLICY_TABS = [
  { kind: "privacy", label: "Privacy Policy", path: "/privacy" },
  { kind: "terms", label: "Terms & Conditions", path: "/terms" },
  { kind: "returns", label: "Return Policy", path: "/returns" },
  { kind: "cookies", label: "Cookie Notice", path: "/cookies" },
];

const POLICY_CONTENT = {
  privacy: {
    title: "Privacy Policy",
    description:
      "How Vibe It collects, uses, secures, and protects your personal information when you browse, shop, or manage an account in Pakistan.",
    intro:
      "At Vibe It, we only collect the information needed to deliver your orders, keep your account secure, and prevent fraud. This policy explains what data we handle, how our platform stores and protects it, who we share it with, and what choices you have.",
    sections: [
      {
        heading: "1. Information we collect",
        paragraphs: [
          "When you create an account, place an order, or contact our team, we collect the details you provide directly. This includes your full name, email address, phone number, delivery address, city, postal code, and optional order notes.",
          "If you sign up for stock alerts or our newsletter, we store your email address for those updates. If you post a product review or ask a question on a product page, we store the content you submit along with your display name and city.",
          "For security and order accuracy, our servers also record basic technical details such as your IP address, browser type, session timestamps, and order status history.",
        ],
      },
      {
        heading: "2. How we use your information",
        bullets: [
          "To confirm, pack, ship, and track orders placed on Vibe It.",
          "To verify Cash on Delivery orders using a one-time phone code (OTP) before dispatch.",
          "To send order confirmations, status updates, password reset links, email verification links, and back-in-stock alerts.",
          "To maintain your account features, including order history, saved addresses, and synced wishlist items.",
          "To detect fake orders, repeated delivery refusals, abusive activity, and payment fraud.",
          "To calculate accurate shipping fees, promo eligibility, and refund processing.",
        ],
      },
      {
        heading: "3. Security and how our system protects your data",
        paragraphs: [
          "All store records, orders, and accounts are stored in our secured PostgreSQL database with restricted access controls. Passwords are protected using scrypt cryptographic hashing and are never stored in plain text.",
          "Login sessions use HttpOnly cookies (vibe_access and vibe_refresh) so client-side scripts cannot read your session credentials, paired with CSRF token validation on state-changing requests. Administrative accounts are protected with TOTP two-factor authentication, rate limiting, failed-login lockouts, and immutable audit logs.",
          "Verification links, password reset tokens, and COD OTP codes are hashed before storage, expire automatically, and can only be used once.",
        ],
      },
      {
        heading: "4. Payments and third-party sharing",
        paragraphs: [
          "We do not sell your personal data to advertisers or third parties. We share only the minimum details required with partners that help us fulfill your order:",
        ],
        bullets: [
          "Courier partners (such as TCS, Leopards, or the assigned delivery service) receive your name, phone number, city, and delivery address so they can deliver your parcel.",
          "Online payment providers (such as Safepay, JazzCash, or EasyPaisa, when enabled at checkout) process payment details directly on their secured systems. We receive verified transaction references and payment status notifications via signed webhooks.",
          "Email and SMS delivery services transmit transactional messages such as order updates, verification links, and COD OTP codes.",
          "Law enforcement, regulators, or courts when disclosure is required by Pakistani law or to investigate fraud, cybercrime, or disputes.",
        ],
      },
      {
        heading: "5. Order history and trust scoring",
        paragraphs: [
          "To keep Cash on Delivery sustainable for genuine shoppers across Pakistan, Vibe It maintains an internal customer trust score based on order completion, cancellations, and delivery refusals. Accounts or phone numbers with repeated fake orders, unpicked parcels, or suspected fraud may face COD restrictions or order verification requirements.",
        ],
      },
      {
        heading: "6. Data retention",
        paragraphs: [
          "We keep your account profile active until you ask us to close it. Completed order records, invoices, payment logs, and security audit trails are retained as long as necessary for tax, accounting, warranty, fraud prevention, and legal compliance.",
        ],
      },
      {
        heading: "7. Legal framework and standards",
        paragraphs: [
          "We operate in accordance with applicable laws of Pakistan, including the Electronic Transactions Ordinance, 2002, the Prevention of Electronic Crimes Act, 2016 (PECA), and the Payment Systems and Electronic Fund Transfers Act, 2007. Pakistan has not yet enacted a comprehensive standalone Personal Data Protection Act; however, Vibe It voluntarily follows core international privacy principles aligned with the GDPR and global e-commerce standards, including data minimization, purpose limitation, and transparent access rights.",
        ],
      },
      {
        heading: "8. Your rights and contact",
        paragraphs: [
          `You can update your name, phone number, city, and delivery address anytime from your Account page. To request a copy of your personal data, ask for corrections, unsubscribe from marketing emails, or request account deletion (subject to records we must keep by law), email us at ${CONTACT_EMAIL}.`,
        ],
      },
    ],
  },

  terms: {
    title: "Terms & Conditions",
    description:
      "The terms governing orders, pricing, payments, courier delivery, fraud prevention, and legal rights on Vibe It.",
    intro:
      "Welcome to Vibe It. By visiting our website, creating an account, or placing an order, you agree to be bound by these Terms & Conditions, our Privacy Policy, our Return Policy, and our Cookie Notice. If you do not agree with any part of these terms, please do not use the store.",
    sections: [
      {
        heading: "1. Accounts and eligibility",
        paragraphs: [
          "You must provide accurate, complete, and current contact and shipping details when creating an account or checking out as a guest. You are responsible for keeping your password private and for all activity under your account.",
          "If we detect fake emails, invalid phone numbers, impersonation, or multiple accounts created to abuse promotions or bypass restrictions, we may suspend or permanently close those accounts without prior notice.",
        ],
      },
      {
        heading: "2. Orders, pricing, and availability",
        paragraphs: [
          "All prices are listed in Pakistani Rupees (PKR). Placing an order is an offer to purchase; a binding contract is formed only once we confirm your order and clear any required payment or phone verification.",
          "Our server calculates and validates product prices, stock availability, promo discounts, shipping fees, and the final total at checkout. We reserve the right to cancel an order before dispatch if an item goes out of stock, fails verification, or contains an obvious pricing or listing error. Any amount already paid on a cancelled order will be refunded.",
        ],
      },
      {
        heading: "3. Payments and Cash on Delivery (COD)",
        paragraphs: [
          "We accept Cash on Delivery across Pakistan along with supported online payment methods or bank transfer where enabled at checkout. COD orders require phone verification via a one-time code before dispatch.",
          "Online payments are confirmed only after verified gateway webhook confirmation. You must not initiate false payment disputes or chargebacks for orders that have been delivered or already refunded.",
        ],
      },
      {
        heading: "4. Order cancellations and parcel refusal",
        paragraphs: [
          "You may cancel an order directly before it moves into processing or dispatch. Once a parcel is handed to the courier, cancellation is treated as a refusal or return subject to our Return Policy.",
          "Repeatedly cancelling orders after dispatch, refusing to pick up COD parcels, ignoring courier confirmation calls, or submitting false addresses harms store operations and courier delivery networks. Any such behavior negatively affects your order history and internal trust score on Vibe It. Where permitted by law, confirmed refusal and fraud risk records may also affect your eligibility and reputation across participating courier verification networks and e-commerce platforms operating nationwide in Pakistan, including loss of Cash on Delivery privileges.",
        ],
      },
      {
        heading: "5. Fraud prevention and legal action",
        paragraphs: [
          "We take fraud, scams, fake orders, identity misuse, chargeback abuse, and tampering seriously. If any customer or visitor attempts to defraud Vibe It, uses stolen payment details, submits fabricated return claims, swaps items inside return parcels, abuses promo systems, or interferes with our website security, we reserve the full right to cancel active orders, blacklist the associated account, phone number, email, and address, and initiate civil and criminal legal action.",
          "In cases of fraud or cybercrime, we reserve the right to report the matter and share relevant transaction logs, IP addresses, and communication records with the Federal Investigation Agency (FIA) Cyber Crime Wing, law enforcement agencies, and courts under applicable laws of Pakistan.",
        ],
      },
      {
        heading: "6. Product reviews, Q&A, and acceptable use",
        paragraphs: [
          "Only verified buyers with a delivered order may submit product reviews. Reviews and questions must be honest, respectful, and free of spam, fake claims, defamatory statements, or promotional links. We may moderate, hide, or remove content that breaks these rules.",
          "You may not scrape the site, deploy automated bots, upload malicious code, attempt unauthorized access, or bypass security controls.",
        ],
      },
      {
        heading: "7. Intellectual property",
        paragraphs: [
          "All Vibe It branding, logos, layouts, product copy, graphics, and software code are owned by or licensed to Vibe It. You may not copy, republish, or use them commercially without our written permission.",
        ],
      },
      {
        heading: "8. Limitation of liability",
        paragraphs: [
          "We aim to keep product photos, descriptions, stock counts, and delivery estimates accurate. Colors may look slightly different depending on your screen settings. To the fullest extent allowed by law, Vibe It is not liable for indirect, incidental, or consequential losses, or for courier delays caused by weather, public holidays, strikes, or events outside our reasonable control.",
        ],
      },
      {
        heading: "9. Governing law and disputes",
        paragraphs: [
          "These Terms & Conditions are governed by the laws of the Islamic Republic of Pakistan. Relevant statutes include the Contract Act, 1872, the Sale of Goods Act, 1930, the Electronic Transactions Ordinance, 2002, the Prevention of Electronic Crimes Act, 2016 (PECA), the Payment Systems and Electronic Fund Transfers Act, 2007, and applicable provincial consumer protection laws such as the Punjab Consumer Protection Act, 2005 and the Sindh Consumer Protection Act, 2014.",
          "Where international cross-border standards or payment-network rules apply to online transactions, those obligations are observed alongside Pakistani law. Any dispute that cannot be resolved amicably through customer support will fall under the jurisdiction of the competent courts in Pakistan.",
        ],
      },
      {
        heading: "10. Updates and contact",
        paragraphs: [
          `We may update these terms as our services or legal obligations change. The latest version is always published on this page with the updated date at the top. For questions, email ${CONTACT_EMAIL}.`,
        ],
      },
    ],
  },

  returns: {
    title: "Return & Exchange Policy",
    description:
      "Return window, product condition rules, warranty exceptions, and refund timelines for Vibe It orders in Pakistan.",
    intro:
      "We want every Vibe It delivery to reach you in proper shape. Please inspect your parcel right after delivery and keep your order number ready if you need to raise a return or exchange request.",
    sections: [
      {
        heading: "1. Two-day return window",
        paragraphs: [
          "You may request a return or exchange within 2 days (48 hours) of the courier delivery timestamp. Requests submitted after 2 days from delivery are not accepted, unless a specific written warranty was expressly provided on the product listing or invoice at the time of purchase.",
        ],
      },
      {
        heading: "2. Mandatory product condition",
        paragraphs: [
          "Every returned item goes through a physical inspection at our warehouse before a refund or exchange is approved. To qualify for return:",
        ],
        bullets: [
          "The product must be in exact original, unused condition with zero scratches, dents, stains, or signs of wear.",
          "All original boxes, protective wrapping, seals, tags, user manuals, warranty cards, freebies, and accessories must be complete and undamaged.",
          "Do not paste tape, courier slips, or stickers directly onto the product's retail box. Place it inside an outer shipping flyer or box.",
          "If a product arrived damaged, defective, wrong, or incomplete, share clear photos or an unboxing video along with your order number within 2 days of delivery.",
        ],
      },
      {
        heading: "3. Non-returnable items and rejections",
        paragraphs: [
          "Personal hygiene items, opened beauty or care products, used goods, scratched or damaged items, and products missing original packaging or accessories cannot be returned unless they arrived defective or incorrect from our side.",
          "If a returned parcel fails inspection (for example, the item is used, scratched, swapped, or missing parts), we reserve the right to reject the return and ship the item back to you at your expense. Fraudulent return claims or swapped items are handled under the fraud and legal action terms in our Terms & Conditions.",
        ],
      },
      {
        heading: "4. Warranty exceptions",
        paragraphs: [
          "Where a product page or invoice specifically includes a brand or store warranty longer than 2 days, faults covered under that warranty will be handled according to the stated warranty terms during the warranty period. Normal wear and tear, accidental drops, water damage, and misuse are not covered.",
        ],
      },
      {
        heading: "5. Courier refusal at delivery",
        paragraphs: [
          "Please do not reject a confirmed Cash on Delivery parcel at the doorstep without a valid reason. If you believe something is wrong after opening, accept the delivery and contact our team within 2 days so we can resolve it properly. Unjustified refusals or repeated failed pickups are recorded in your order history and can restrict your future ordering and COD eligibility across Vibe It and participating nationwide delivery networks.",
        ],
      },
      {
        heading: "6. Refunds and processing times",
        paragraphs: [
          "Once your returned item passes inspection, approved refunds are issued as follows:",
        ],
        bullets: [
          "Online card payments and digital wallets (Safepay, JazzCash, EasyPaisa): refunded to the original payment method within 5 to 10 working days depending on your bank or wallet provider.",
          "Cash on Delivery (COD) and bank transfers: refunded via verified bank transfer or agreed store method within 3 to 7 working days after you provide accurate account details.",
          "Original delivery fees are refunded only when the return is due to a damaged, defective, or wrong item sent by us.",
        ],
      },
      {
        heading: "7. How to request a return",
        paragraphs: [
          `Log in to your Account or open the Track Order page to submit a return or refund request with your order number and reason, or email ${CONTACT_EMAIL} within 2 days of delivery. Attach clear photos of the parcel and product so our team can review your request faster.`,
        ],
      },
      {
        heading: "8. Legal rights",
        paragraphs: [
          "Nothing in this policy limits statutory rights granted under applicable Pakistani consumer protection laws, including the Punjab Consumer Protection Act, 2005, the Sindh Consumer Protection Act, 2014, and the Sale of Goods Act, 1930, in relation to defective or misrepresented goods.",
        ],
      },
    ],
  },

  cookies: {
    title: "Cookie Notice",
    description:
      "Details on the exact cookies and browser storage used by Vibe It for secure login, CSRF protection, shopping bag, and preferences.",
    intro:
      "Cookies and browser local storage help Vibe It keep your session secure, protect checkout forms from tampering, and remember your shopping bag between visits. This notice lists exactly what our storefront uses and why.",
    sections: [
      {
        heading: "1. Essential cookies we set",
        paragraphs: [
          "These cookies are strictly necessary for account login, session refresh, and security. Because the storefront cannot function safely without them, they remain active when you sign in or use checkout:",
        ],
        bullets: [
          "vibe_access (HttpOnly): holds your short-lived encrypted session token so the server knows you are signed in.",
          "vibe_refresh (HttpOnly): securely rotates and renews your active session without asking you to log in on every page.",
          "vibe_csrf: protects checkout, account updates, and admin actions against Cross-Site Request Forgery (CSRF) attacks.",
        ],
      },
      {
        heading: "2. Local browser storage we use",
        paragraphs: [
          "In addition to cookies, our frontend uses your browser's local storage so basic shopping features work smoothly even before you sign in:",
        ],
        bullets: [
          "vibe_cart: saves items currently in your shopping bag and their quantities on your device.",
          "vibe_wishlist: saves your wishlist items while browsing as a guest; once you sign in, these items sync to your account and the local copy is cleared.",
        ],
      },
      {
        heading: "3. Analytics and third-party tools",
        paragraphs: [
          "Vibe It does not use invasive third-party advertising trackers to sell your browsing profile. If optional performance or analytics tools are enabled in the future, they will be disclosed here and configured in line with applicable privacy requirements.",
        ],
      },
      {
        heading: "4. Managing or clearing cookies",
        paragraphs: [
          "You can clear or block cookies and site storage anytime through your browser settings. Please note that blocking vibe_access, vibe_refresh, or vibe_csrf will prevent you from staying signed in, saving your wishlist, or completing checkout securely.",
        ],
      },
      {
        heading: "5. Questions",
        paragraphs: [
          `If you have any questions about how Vibe It uses cookies or browser storage, reach us at ${CONTACT_EMAIL}.`,
        ],
      },
    ],
  },
};

export function PolicyPage({ kind }) {
  const activeKind = POLICY_CONTENT[kind] ? kind : "privacy";
  const page = POLICY_CONTENT[activeKind];

  return (
    <main className="mx-auto max-w-3xl px-5 py-14 sm:px-8 sm:py-16">
      <Seo
        title={`${page.title} | Vibe It`}
        description={page.description}
        canonical={`${window.location.origin}/${activeKind}`}
      />

      <div className="mb-8 flex flex-wrap gap-2 border-b border-[#eee8f3] pb-5">
        {POLICY_TABS.map((tab) => {
          const isActive = tab.kind === activeKind;
          return (
            <Link
              key={tab.kind}
              to={tab.path}
              className={`rounded-full px-4 py-2 text-xs font-bold transition ${
                isActive
                  ? "bg-vibe text-white"
                  : "border border-[#e8e1ee] bg-white text-[#5c5663] hover:border-vibe hover:text-vibe"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>

      <p className="text-[11px] font-bold uppercase tracking-wider text-vibe">
        Last updated: {LAST_UPDATED}
      </p>
      <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
        {page.title}
      </h1>
      <p className="mt-4 text-sm leading-7 text-[#55505c]">{page.intro}</p>

      <div className="mt-10 space-y-8">
        {page.sections.map((section) => (
          <section key={section.heading} className="space-y-3">
            <h2 className="font-display text-xl font-extrabold text-ink">
              {section.heading}
            </h2>
            {section.paragraphs?.map((paragraph, idx) => (
              <p key={idx} className="text-sm leading-7 text-[#55505c]">
                {paragraph}
              </p>
            ))}
            {section.bullets?.length > 0 && (
              <ul className="list-disc space-y-2 pl-5 text-sm leading-7 text-[#55505c]">
                {section.bullets.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      <div className="mt-12 rounded-2xl border border-[#eee8f3] bg-[#fbf9fd] p-5 text-xs leading-6 text-[#68636e]">
        Have a question about this policy or need help with an order? Contact{" "}
        <a
          href={`mailto:${CONTACT_EMAIL}`}
          className="font-bold text-vibe hover:underline"
        >
          {CONTACT_EMAIL}
        </a>{" "}
        with your order number or account email.
      </div>
    </main>
  );
}
