import { useEffect } from "react";
import { Link } from "react-router-dom";

import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import "../styles/terms-conditions.css";
import "../styles/privacy-policy.css";

const CONTACT_EMAIL = "jpsmarttechlabs@gmail.com";
const LAST_UPDATED = "29 December 2026";

// Written for the site as it works today: update it when a new service
// provider, tracker or kind of personal data is added.
const sections = [
  {
    title: "Who We Are",
    paragraphs: [
      "JP SMART TECH LABS (\"we\", \"us\") designs and manufactures 3D-printed products and offers custom 3D printing and prototyping services from Coimbatore, Tamil Nadu, India.",
      "This policy explains what personal data we collect when you use our website, place an order, send a custom or bulk order request, or contact us, and how we use and protect it. It is written with the Digital Personal Data Protection Act, 2023 and the Information Technology Act, 2000 in mind.",
    ],
  },
  {
    title: "Information We Collect",
    paragraphs: ["We only collect what we need to run the shop and serve you:"],
    bullets: [
      "Account details: your name, email address, phone number and password. Passwords are stored only as a secure hash by our authentication provider; we never see or store your actual password. If you sign in with Google, we receive your name and email address from Google, and ask you for your phone number.",
      "Order details: delivery addresses, the products you order, order and delivery status, and your order history. If you choose \"use my location\" when adding an address, your device location is used to fill in the address.",
      "Payment details: online payments are handled by Razorpay. We never receive or store your card, UPI or bank details; we keep only the payment reference, amount and status.",
      "Custom and bulk order requests: the description, 3D model or reference files you upload, print preferences and, for bulk orders, any company name, GSTIN, phone number and delivery city you give us.",
      "Personalised products: the text, photos or videos you give us to make a personalised product.",
      "Reviews: your star rating, review text and any photos or videos you attach. Published reviews show only your first name.",
      "Messages: what you send us through the contact form, email or WhatsApp.",
      "Technical data: your IP address and basic request information, used for security and to prevent abuse.",
    ],
  },
  {
    title: "How We Use Your Information",
    bullets: [
      "To create and manage your account and keep it secure.",
      "To process, make, deliver and support your orders, including refunds and cancellations.",
      "To prepare quotations for custom and bulk orders.",
      "To send service emails such as email verification, password reset, order confirmation, delivery and refund updates.",
      "To tell you about coupons and offers, in your account on the website and by email. You can turn this off at any time in My Account under Notifications, or with the link in every offer email.",
      "To show product reviews to other shoppers once they are approved.",
      "To answer your questions and resolve complaints or warranty claims.",
      "To meet legal, tax and accounting obligations, and to prevent fraud and misuse.",
    ],
    ending:
      "We do not sell your personal data, and we do not use advertising cookies. We use analytics cookies only if you allow them.",
  },
  {
    id: "cookies",
    title: "Cookies & Local Storage",
    paragraphs: [
      "We do not use advertising cookies. Analytics cookies are used only if you allow them. On your first visit we ask which optional cookies you allow, and you can change your choice at any time with \"Cookie settings\" at the bottom of every page.",
    ],
    bullets: [
      "Essential (always on): secure sign-in cookies that keep you signed in and protect your account (jp_at, jp_rt and jp_csrf, set by our API and not readable by page scripts); your guest cart and sign-in details in your browser's storage; Cloudflare Turnstile security checks; and Razorpay when you pay.",
      "Preferences (only if you allow them): your light or dark theme, which guides you have already seen, the shop's products, categories and offers as you last saw them (so they show faster next time), and your cart and wishlist counts for the current browser tab.",
      "Analytics (only if you allow them): Google Analytics, loaded through Google Tag Manager, sets the _ga cookies and tells us which pages are visited, how visitors reach us, and their device type and approximate location. If you turn it off, it stops and we delete these cookies.",
    ],
    ending:
      "If you refuse preferences, the site still works; it simply forgets those choices when you leave. Sign-in cookies keep you signed in for up to 180 days after your last visit and are removed when you log out. If you untick \"Keep me signed in\" when you log in, they last only until you close the browser.",
  },
  {
    title: "Service Providers We Share Data With",
    paragraphs: [
      "We share personal data only with providers that help us run the website, and only for that purpose:",
    ],
    bullets: [
      "Supabase: our database, sign-in and file storage provider.",
      "Razorpay: online payments and refunds.",
      "Resend: sending our service emails.",
      "Telegram: alerts to our own store account about new orders, messages and custom requests, if we use them. They can include your name, your order number and the subject of your message.",
      "Google: when you choose \"Sign in with Google\", and for visit statistics (Google Analytics) if you allow analytics cookies.",
      "OpenStreetMap (Nominatim): turns your location into an address, only when you use \"use my location\".",
      "Cloudflare: CAPTCHA checks, if enabled.",
      "Courier partners: your name, phone number and delivery address, when an order is sent by courier. While we deliver orders ourselves, this information stays with us.",
    ],
    ending:
      "Some of these providers may store data on servers outside India. We may also disclose information when required by law or to protect our rights.",
  },
  {
    title: "How Long We Keep Your Data",
    paragraphs: [
      "We keep your account data for as long as your account is open. Order, payment and bill records are kept for as long as Indian tax and accounting laws require, even if you close your account.",
      "Photos and videos for personalised products are deleted when you remove the product from your cart. Once ordered, they are kept with the order so we can make, reprint or support it.",
      "Custom request files are kept while your request is open and for a reasonable time afterwards so we can reprint or support the order. Review photos and videos are kept while the review is published; you can remove them by editing your review.",
    ],
  },
  {
    title: "How We Protect Your Data",
    paragraphs: [
      "Data is sent over encrypted (HTTPS) connections. Access to customer data is restricted by account role, and every database table is protected so customers can only see their own records. Files you upload for custom requests and personalised products are private and only visible to you and our team.",
      "No system is completely secure, but we take reasonable measures to protect your information and will act promptly if a breach affects you.",
    ],
  },
  {
    title: "Your Rights",
    paragraphs: ["Subject to applicable law, you can:"],
    bullets: [
      "Access a summary of the personal data we hold about you.",
      "Correct or update your details. Most can be changed in My Account.",
      "Ask us to erase your data, except records we must keep by law.",
      "Withdraw consent, for example by closing your account.",
      "Raise a complaint (grievance) with us, and if not resolved, with the Data Protection Board of India.",
      "Nominate another person to exercise these rights on your behalf in the event of death or incapacity.",
    ],
    ending: `To use any of these rights, email us at ${CONTACT_EMAIL}. We will reply within a reasonable time.`,
  },
  {
    title: "Children",
    paragraphs: [
      "Our website is intended for users aged 18 and above. If you are under 18, please use the website with the involvement and consent of a parent or guardian.",
    ],
  },
  {
    title: "Changes to This Policy",
    paragraphs: [
      `We may update this policy when our services or the law change. The date at the top shows when it was last updated (${LAST_UPDATED}). Significant changes will be shown on this page.`,
    ],
  },
];

function PrivacyPolicyPage() {
  useEffect(() => {
    document.title = "Privacy Policy | JP Smart Tech Labs";
  }, []);

  return (
    <>
      <Navbar />

      <main className="terms-page privacy-page">
        <section className="privacy-hero">
          <div className="privacy-hero-inner">
            <div className="terms-breadcrumb">
              Legal <span>/</span> Privacy
            </div>
            <h1>Privacy policy</h1>
            <p>
              How we collect, use and protect your personal data when you shop,
              order custom prints or contact JP SMART TECH LABS.
            </p>
            <small>Last updated: {LAST_UPDATED}</small>
          </div>
        </section>

        <section className="terms-content" id="policy-content">
          <h2 className="sr-only">Policy sections</h2>
          <div className="terms-sections">
            {sections.map((section, index) => (
              <article className="terms-section-card" key={section.title} id={section.id}>
                <div className="terms-section-number">{String(index + 1).padStart(2, "0")}</div>

                <div className="terms-section-body">
                  <h3>{section.title}</h3>

                  {section.paragraphs?.map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}

                  {section.bullets && (
                    <ul>
                      {section.bullets.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  )}

                  {section.ending && <p>{section.ending}</p>}
                </div>
              </article>
            ))}
          </div>

          <div className="privacy-contact-card">
            <h2>Questions or requests?</h2>
            <p>
              Contact our grievance officer at{" "}
              <a href={`mailto:${CONTACT_EMAIL}?subject=Privacy%20request`}>{CONTACT_EMAIL}</a> or
              call <a href="tel:+918300635597">+91 8300635597</a>. You can also read our{" "}
              <Link to="/terms-and-conditions">Terms &amp; Conditions</Link>.
            </p>
            <p className="privacy-address">JP SMART TECH LABS · Coimbatore, Tamil Nadu, India</p>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
}

export default PrivacyPolicyPage;
