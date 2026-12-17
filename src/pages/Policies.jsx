import React from "react";
import { Seo } from "../components/Seo";

const pages = {
  privacy: {
    title: "Privacy Policy",
    intro: "VIBE.pk collects only the information needed to process orders, provide customer support and protect the service.",
    sections: [
      ["Information we use", "Account, checkout, order history and verification details may be processed to fulfill purchases and prevent fraud."],
      ["Fraud prevention", "We may use order history and contact information to identify suspicious activity and protect customers and the store."],
      ["Cookies", "Essential and security cookies are used for sessions and fraud prevention. Optional analytics are enabled only where configured."],
      ["Your choices", "Contact us to request access, correction or deletion of personal data, subject to legal and transaction-retention requirements."],
    ],
  },
  terms: {
    title: "Terms & Conditions",
    intro: "By using VIBE.pk, placing an order or creating an account, you agree to these store terms.",
    sections: [
      ["Orders", "An order is accepted only after confirmation. Availability and payment verification may affect fulfillment."],
      ["Pricing", "Prices are shown in PKR. The server-calculated order total is the amount charged or collected."],
      ["Returns", "Returns and exchanges are handled according to the Return Policy and applicable product conditions."],
      ["Acceptable use", "Do not abuse the service, bypass controls or submit fraudulent orders or reviews."],
    ],
  },
  returns: {
    title: "Return & Exchange Policy",
    intro: "Please inspect your delivery promptly and contact customer care with your order number.",
    sections: [
      ["Eligibility", "Return requests must include the reason and item condition. Hygiene-sensitive and used items may be non-returnable unless defective."],
      ["Courier refusal", "Refusals or failed deliveries may affect future COD eligibility and are reviewed by the store."],
      ["Refunds", "Approved refunds are processed through the original payment method where supported, or by a store-defined alternative."],
    ],
  },
  cookies: {
    title: "Cookie Notice",
    intro: "VIBE.pk uses essential cookies for secure sessions, CSRF protection and store preferences.",
    sections: [
      ["Essential cookies", "Authentication and security cookies are required for account and checkout operations."],
      ["Optional analytics", "Analytics may be enabled through environment configuration; the store should obtain consent where required."],
      ["Control", "Browser settings can block cookies, but secure account and checkout features may stop working."],
    ],
  },
};

export function PolicyPage({ kind }) {
  const page = pages[kind] || pages.privacy;
  return (
    <main className="mx-auto max-w-3xl px-5 py-16 sm:px-8">
      <Seo title={`${page.title} — VIBE.pk`} description={page.intro} canonical={`${window.location.origin}/${kind}`} />
      <h1 className="font-display text-4xl font-extrabold">{page.title}</h1>
      <p className="mt-5 text-sm leading-7 text-[#68636e]">{page.intro}</p>
      <div className="mt-10 space-y-8">
        {page.sections.map(([heading, text]) => (
          <section key={heading}>
            <h2 className="font-display text-xl font-extrabold">{heading}</h2>
            <p className="mt-2 text-sm leading-7 text-[#68636e]">{text}</p>
          </section>
        ))}
      </div>
    </main>
  );
}
