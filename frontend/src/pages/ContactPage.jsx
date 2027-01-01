import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Mail,
  Phone,
  MapPin,
  MessageCircle,
  Send,
} from "lucide-react";

import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import PageScene from "../components/common/PageScene";

import {
  CONTACT_CITY,
  CONTACT_EMAIL,
  CONTACT_PHONE,
  CONTACT_PHONE_LINK,
  CONTACT_WHATSAPP,
  WHATSAPP_NUMBER,
} from "../data/contact";
import "../styles/pages.css";
import "../styles/contact.css";

import { getApiErrorMessage, getAuthSession } from "../services/api";
import { sendContactMessage } from "../services/contactService";

const MESSAGE_MAX_LENGTH = 5000;

// Prefill name and email for signed-in users.
const getInitialForm = () => {
  const profile = getAuthSession()?.profile;

  return {
    name: profile?.full_name || "",
    email: profile?.email || "",
    phone: "",
    subject: "",
    message: "",
    hpCheck: "", // honeypot (hidden from people)
  };
};

const validateForm = ({ name, email, phone, subject, message }) => {
  if (name.trim().length < 2) return "Please enter your full name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return "Please enter a valid email address.";
  }
  if (phone.trim() && !/^\+?[0-9]{7,15}$/.test(phone.replace(/[\s()-]/g, ""))) {
    return "Please enter a valid phone number.";
  }
  if (subject.trim().length < 2) return "Please enter a subject.";
  if (message.trim().length < 10) {
    return "Please write a message of at least 10 characters.";
  }
  return "";
};

function ContactPage() {
  const [formData, setFormData] = useState(getInitialForm);

  const [notice, setNotice] = useState("");
  const [noticeType, setNoticeType] = useState("success");
  const [isSending, setIsSending] = useState(false);

  const handleChange = (e) => {
    const { name } = e.target;
    // Phone accepts digits, a leading +, spaces, brackets and hyphens only.
    const value =
      name === "phone"
        ? e.target.value.replace(/[^\d+\s()-]/g, "").replace(/(?!^)\+/g, "")
        : e.target.value;

    setFormData((current) => ({
      ...current,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (isSending) return;

    const validationError = validateForm(formData);

    if (validationError) {
      setNoticeType("error");
      setNotice(validationError);
      return;
    }

    setIsSending(true);
    setNotice("");

    try {
      const message = await sendContactMessage({
        name: formData.name.trim(),
        email: formData.email.trim().toLowerCase(),
        phone: formData.phone.trim(),
        subject: formData.subject.trim(),
        message: formData.message.trim(),
        website: formData.hpCheck,
      });

      setFormData(getInitialForm());
      setNoticeType("success");
      setNotice(
        message ||
          "Thank you! Your message has been sent. We will get back to you soon."
      );
    } catch (error) {
      setNoticeType("error");
      setNotice(
        getApiErrorMessage(
          error,
          "Unable to send your message. Please try again or contact us on WhatsApp."
        )
      );
    } finally {
      setIsSending(false);
    }
  };

  return (
    <>
      <Navbar />

      <main className="contact-page">
        <section className="page-band jp-scene-band" aria-labelledby="contact-title">
          <PageScene name="contact" />
          <div className="contact-container">
            <nav className="page-breadcrumb" aria-label="Breadcrumb">
              <Link to="/">Home</Link> <span aria-hidden="true">/</span> <span>Contact us</span>
            </nav>
            <h1 id="contact-title">Get in touch with our workshop</h1>
            <p className="info-lead">
              Questions about a 3D print, custom prototyping or bulk orders? Message our
              Coimbatore team, or WhatsApp us for the fastest reply.
            </p>
            <ul className="page-facts">
              <li>Coimbatore workshop</li>
              <li>{CONTACT_PHONE}</li>
              <li>WhatsApp available</li>
            </ul>
          </div>
        </section>

        <section className="contact-main-section">
          <div className="contact-container contact-main-grid">

            {/* LEFT CONTACT INFORMATION */}
            <div className="contact-left">
              <section className="contact-card" aria-labelledby="contact-channels-title">
                <h2 id="contact-channels-title">Quick contact channels</h2>
                <ul className="contact-detail-list">
                  <li className="contact-detail-item">
                    <span className="contact-detail-icon contact-icon-whatsapp" aria-hidden="true">
                      <MessageCircle size={20} />
                    </span>
                    <div>
                      <span>WhatsApp</span>
                      <h3><a href={CONTACT_WHATSAPP} target="_blank" rel="noopener noreferrer">{WHATSAPP_NUMBER}</a></h3>
                      <small>Fastest response for STL quotes, pricing and order updates.</small>
                    </div>
                  </li>
                  <li className="contact-detail-item">
                    <span className="contact-detail-icon" aria-hidden="true"><Phone size={20} /></span>
                    <div>
                      <span>Call the workshop</span>
                      <h3><a href={CONTACT_PHONE_LINK}>{CONTACT_PHONE}</a></h3>
                    </div>
                  </li>
                  <li className="contact-detail-item">
                    <span className="contact-detail-icon" aria-hidden="true"><Mail size={20} /></span>
                    <div>
                      <span>Email</span>
                      <h3><a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></h3>
                      <small>Send CAD drawings, specifications or bulk order details.</small>
                    </div>
                  </li>
                </ul>
              </section>

              <section className="contact-card" aria-labelledby="contact-location-title">
                <h2 id="contact-location-title">Our workshop</h2>
                <p className="contact-location">
                  <MapPin size={18} aria-hidden="true" />
                  <span>
                    <strong>JP Smart Tech Labs</strong>
                    {CONTACT_CITY}
                  </span>
                </p>
                <p className="contact-muted">Visits by appointment. Message us first and we will share directions.</p>
                <a
                  className="contact-map-link"
                  href="https://www.google.com/maps/search/?api=1&query=Coimbatore%2C%20Tamil%20Nadu"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open Coimbatore in Google Maps <span aria-hidden="true">→</span>
                </a>
              </section>

              <section className="contact-card contact-card-tip" aria-labelledby="contact-price-title">
                <h2 id="contact-price-title">Looking to price a print?</h2>
                <p className="contact-muted">
                  Sending an STL model? Use our 3D customizer for an instant estimate, or{" "}
                  <Link to="/quote">request a quote</Link> to attach files.
                </p>
                <Link to="/customize" className="contact-map-link">
                  Price your print instantly <span aria-hidden="true">→</span>
                </Link>
              </section>
            </div>

            {/* RIGHT CONTACT FORM */}
            <div className="contact-form-card" id="contact-form">

              <div className="contact-form-heading">
                <h2>Send us a message</h2>
                <p>All fields are needed except phone.</p>
              </div>

              <form onSubmit={handleSubmit} noValidate aria-busy={isSending}>

                {/* Honeypot: hidden from people, catches spam bots. Its name must
                    not look like a real field (e.g. "website"), or browser
                    autofill fills it and real messages are thrown away. */}
                <div className="contact-honeypot" aria-hidden="true">
                  <label htmlFor="contact-hp-check">Leave this empty</label>
                  <input
                    id="contact-hp-check"
                    name="hpCheck"
                    type="text"
                    tabIndex={-1}
                    autoComplete="new-password"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    value={formData.hpCheck}
                    onChange={handleChange}
                  />
                </div>

                <div className="contact-field">
                  <label htmlFor="contact-name">Your name</label>
                  <input
                    id="contact-name"
                    name="name"
                    type="text"
                    placeholder=""
                    value={formData.name}
                    onChange={handleChange}
                    autoComplete="name"
                    maxLength={120}
                    required
                    disabled={isSending}
                  />
                </div>

                <div className="contact-input-grid">
                  <div className="contact-field">
                    <label htmlFor="contact-email">Email</label>
                    <input
                      id="contact-email"
                      name="email"
                      type="email"
                      placeholder="you@example.com"
                      value={formData.email}
                      onChange={handleChange}
                      autoComplete="email"
                      maxLength={255}
                      required
                      disabled={isSending}
                    />
                  </div>

                  <div className="contact-field">
                    <label htmlFor="contact-phone">Phone <small>(optional)</small></label>
                    <input
                      id="contact-phone"
                      name="phone"
                      type="tel"
                      placeholder="+91"
                      value={formData.phone}
                      onChange={handleChange}
                      autoComplete="tel"
                      inputMode="tel"
                      maxLength={20}
                      disabled={isSending}
                    />
                  </div>
                </div>


                <div className="contact-field">
                  <label htmlFor="contact-subject">Subject</label>
                  <input
                    type="text"
                    id="contact-subject"
                    name="subject"
                    value={formData.subject}
                    onChange={handleChange}
                    placeholder="For example: price for 50 keychains"
                    maxLength={200}
                    required
                    disabled={isSending}
                  />
                </div>

                <div className="contact-field">
                  <label htmlFor="contact-message">Message</label>
                  <textarea
                    id="contact-message"
                    name="message"
                    rows="5"
                    placeholder="Tell us what you need, how many, and by when."
                    value={formData.message}
                    onChange={handleChange}
                    maxLength={MESSAGE_MAX_LENGTH}
                    aria-describedby="contact-message-count"
                    required
                    disabled={isSending}
                  />
                  <small id="contact-message-count" className="contact-char-count">
                    {formData.message.length}/{MESSAGE_MAX_LENGTH}
                  </small>
                </div>

                <button
                  type="submit"
                  className="contact-submit-button"
                  disabled={isSending}
                >
                  <Send size={16} aria-hidden="true" />
                  {isSending ? "Sending…" : "Send message"}
                </button>

                {notice && (
                  <p
                    className={`contact-form-notice ${noticeType === "error" ? "is-error" : ""}`}
                    role={noticeType === "error" ? "alert" : "status"}
                  >
                    {notice}
                  </p>
                )}
              </form>
            </div>

          </div>
        </section>

        <section className="contact-faq" aria-labelledby="faq-title">
          <div className="contact-container">
            <h2 id="faq-title">Frequently asked questions</h2>
            <dl className="faq-grid">
              <div>
                <dt>What file formats do you accept?</dt>
                <dd>STL, OBJ, 3MF or STEP. You can also send dimensioned drawings, sketches or photos with a quote request.</dd>
              </div>
              <div>
                <dt>How long does custom printing take?</dt>
                <dd>It depends on size, material and quantity. We confirm the timeline with your quote before printing starts.</dd>
              </div>
              <div>
                <dt>Do you deliver outside Coimbatore?</dt>
                <dd>Yes. We deliver ourselves nearby and send other orders by courier, with tracking in My Orders.</dd>
              </div>
              <div>
                <dt>Can you help choose the right material?</dt>
                <dd>Yes. Tell us where the part will be used (heat, outdoors, impact, flexibility) and we will recommend PLA, PETG, ABS, TPU, Nylon or Resin.</dd>
              </div>
            </dl>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
}

export default ContactPage;
