import { useState } from "react";
import {
  Mail,
  Phone,
  MapPin,
  MessageCircle,
  Send,
} from "lucide-react";

import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";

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
    website: "", // honeypot (hidden from people)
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
    const { name, value } = e.target;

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
        website: formData.website,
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
        <section className="contact-main-section">
          <div className="contact-container contact-main-grid">

            {/* LEFT CONTACT INFORMATION */}
            <div className="contact-left">
              <span className="contact-eyebrow">GET IN TOUCH</span>

              <h1>
                We're here
                <br />
                <span>to help.</span>
              </h1>

              <p className="contact-intro">
                Whether you want to know more about our 3D printing
                services, customized products, or have an engineering
                requirement, feel free to reach out to us.
              </p>

              <div className="contact-detail-list">

                <div className="contact-detail-item">
                  <div className="contact-detail-icon">
                    <Mail size={20} />
                  </div>
                  <div>
                    <span>EMAIL</span>
                    <h3><a href="mailto:jpsmarttechlabs@gmail.com">jpsmarttechlabs@gmail.com</a></h3>
                  </div>
                </div>

                <div className="contact-detail-item">
                  <div className="contact-detail-icon">
                    <Phone size={20} />
                  </div>
                  <div>
                    <span>PHONE</span>
                    <h3><a href="tel:+918600635597">+91 8600635597</a></h3>
                  </div>
                </div>

                <div className="contact-detail-item">
                  <div className="contact-detail-icon">
                    <MapPin size={20} />
                  </div>
                  <div>
                    <span>LOCATION</span>
                    <h3>Coimbatore</h3>
                    <p>Tamil Nadu, India</p>
                  </div>
                </div>

              </div>

              <a className="contact-whatsapp-note" href="https://wa.me/918600635597" target="_blank" rel="noreferrer">
                <div className="contact-whatsapp-icon">
                  <MessageCircle size={21} />
                </div>
                <div>
                  <strong>Let's discuss your idea.</strong>
                  <p>
                    Share your project requirements with JP SMART TECH LABS.
                  </p>
                </div>
              </a>
            </div>

            {/* RIGHT CONTACT FORM */}
            <div className="contact-form-card" id="contact-form">

              <div className="contact-form-heading">
                <h2>Send us a message</h2>
                <p>
                  Fill in the details below and tell us how we can help.
                </p>
              </div>

              <form onSubmit={handleSubmit} noValidate aria-busy={isSending}>

                {/* Honeypot: hidden from people, catches spam bots */}
                <div className="contact-honeypot" aria-hidden="true">
                  <label htmlFor="contact-website">Website</label>
                  <input
                    id="contact-website"
                    name="website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={formData.website}
                    onChange={handleChange}
                  />
                </div>

                <div className="contact-field">
                  <label htmlFor="contact-name">Full Name *</label>
                  <input
                    id="contact-name"
                    name="name"
                    type="text"
                    placeholder="Enter your name"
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
                    <label htmlFor="contact-email">Email Address *</label>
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
                    <label htmlFor="contact-phone">Phone Number</label>
                    <input
                      id="contact-phone"
                      name="phone"
                      type="tel"
                      placeholder="Enter phone number"
                      value={formData.phone}
                      onChange={handleChange}
                      autoComplete="tel"
                      maxLength={20}
                      disabled={isSending}
                    />
                  </div>
                </div>


                <div className="contact-field">
                  <label htmlFor="contact-subject">Subject *</label>
                  <input
                    type="text"
                    id="contact-subject"
                    name="subject"
                    value={formData.subject}
                    onChange={handleChange}
                    placeholder="Enter your subject"
                    maxLength={200}
                    required
                    disabled={isSending}
                  />
                </div>

                <div className="contact-field">
                  <label htmlFor="contact-message">Message *</label>
                  <textarea
                    id="contact-message"
                    name="message"
                    rows="5"
                    placeholder="How can we help you?"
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
                  <Send size={16} />
                  {isSending ? "SENDING..." : "SEND MESSAGE"}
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
      </main>

      <Footer />
    </>
  );
}

export default ContactPage;
