import { Link } from "react-router-dom";
import { Mail, MessageCircle, Phone } from "lucide-react";
import {
  CONTACT_CITY,
  CONTACT_EMAIL,
  CONTACT_PHONE,
  CONTACT_PHONE_LINK,
  CONTACT_WHATSAPP,
} from "../../data/contact";
import "../../styles/sections.css";

// Closing section: reach the workshop directly.
function ContactClose() {
  return (
    <section className="home-contact" aria-labelledby="home-contact-title">
      <div className="home-container home-contact-inner">
        <div>
          <h2 id="home-contact-title">Not sure where to start?</h2>
          <p>
            Send a photo, a sketch or a broken part. We will tell you how to print it
            and what it will cost. Workshop in {CONTACT_CITY.split(",")[0]}.
          </p>
        </div>

        <ul className="home-contact-ways">
          <li>
            <a href={CONTACT_WHATSAPP} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={20} aria-hidden="true" />
              <span>
                <strong>WhatsApp</strong>
                <small>Fastest reply</small>
              </span>
            </a>
          </li>
          <li>
            <a href={CONTACT_PHONE_LINK}>
              <Phone size={20} aria-hidden="true" />
              <span>
                <strong>{CONTACT_PHONE}</strong>
                <small>Call the workshop</small>
              </span>
            </a>
          </li>
          <li>
            <a href={`mailto:${CONTACT_EMAIL}`}>
              <Mail size={20} aria-hidden="true" />
              <span>
                <strong>Email</strong>
                <small>{CONTACT_EMAIL}</small>
              </span>
            </a>
          </li>
          <li>
            <Link to="/quote">
              <span className="home-contact-quote">
                <strong>Request a quote</strong>
                <small>Attach files and details</small>
              </span>
            </Link>
          </li>
        </ul>
      </div>
    </section>
  );
}

export default ContactClose;
