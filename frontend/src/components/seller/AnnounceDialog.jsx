import { useEffect, useState } from "react";
import { Loader2, Megaphone, X } from "lucide-react";

import { sendAnnouncement } from "../../services/sellerService";
import { getApiErrorMessage } from "../../services/api";
import { timeAgo } from "../../utils/timeAgo";
import "../../styles/seller/seller-announce.css";

const people = (count) => `${count} ${count === 1 ? "customer" : "customers"}`;

// What to tell the seller after sending.
const resultText = ({ web, email, emailFailed }, channels) => {
  const parts = [
    channels.web && `${people(web)} on the website`,
    channels.email && `${people(email)} by mail`,
  ].filter(Boolean);
  return `Announcement sent to ${parts.join(" and ")}.${
    emailFailed ? ` ${emailFailed} ${emailFailed === 1 ? "email was" : "emails were"} not sent: the mail service refused them, or its daily limit is used up.` : ""
  }`;
};

/**
 * Announces one coupon or home page offer to the customers.
 * target: { kind: "coupon" | "banner", id, name, title, message }
 * last: its latest announcement; audience: { web, email, emailReady }.
 */
export default function AnnounceDialog({ target, last, audience, onClose, onSent }) {
  const [title, setTitle] = useState(target.title.slice(0, 120));
  const [message, setMessage] = useState(target.message.slice(0, 1000));
  const [channels, setChannels] = useState({ web: true, email: audience?.emailReady !== false });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape" && !sending) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, sending]);

  const places = [
    ["web", "Website", audience && `${people(audience.web)}, in their bell`],
    ["email", "Mail", audience && (audience.emailReady ? people(audience.email) : "Mail is not set up on the server")],
  ];

  const send = async (event) => {
    event.preventDefault();
    if (title.trim().length < 3 || message.trim().length < 5) {
      setError("Write a title and a message.");
      return;
    }
    if (!channels.web && !channels.email) {
      setError("Choose Website, Mail or both.");
      return;
    }

    setSending(true);
    setError("");
    try {
      const sent = await sendAnnouncement({
        kind: target.kind,
        id: target.id,
        title: title.trim(),
        message: message.trim(),
        channels,
      });
      onSent(resultText(sent, channels), sent.emailFailed ? "error" : "success");
    } catch (sendError) {
      setError(getApiErrorMessage(sendError, "Unable to send the announcement."));
      setSending(false);
    }
  };

  return (
    <div className="announce-overlay" onClick={() => !sending && onClose()}>
      <form
        className="announce-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="announce-title"
        onSubmit={send}
        onClick={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <h2 id="announce-title">Announce {target.name}</h2>
            <p>Sends a notification to your customers. It can&apos;t be taken back.</p>
          </div>
          <button type="button" aria-label="Close" disabled={sending} onClick={onClose}><X size={19} /></button>
        </header>

        {last && (
          <p className="announce-last">
            Last announced: {timeAgo(last.created_at)}. {last.website_count} on the website, {last.email_count} by mail.
          </p>
        )}

        <label htmlFor="announce-heading">Title</label>
        <input
          id="announce-heading"
          value={title}
          maxLength={120}
          autoFocus
          onChange={(event) => setTitle(event.target.value)}
        />

        <label htmlFor="announce-message">Message</label>
        <textarea
          id="announce-message"
          rows={6}
          value={message}
          maxLength={1000}
          onChange={(event) => setMessage(event.target.value)}
        />

        <fieldset>
          <legend>Send to</legend>
          {places.map(([key, label, hint]) => (
            <label key={key}>
              <input
                type="checkbox"
                checked={channels[key]}
                disabled={key === "email" && audience?.emailReady === false}
                onChange={(event) => setChannels({ ...channels, [key]: event.target.checked })}
              />
              <span><strong>{label}</strong>{hint}</span>
            </label>
          ))}
        </fieldset>
        <p className="announce-hint">Customers who turned offers off are left out.</p>

        {error && <p className="announce-error" role="alert">{error}</p>}

        <footer>
          <button type="button" disabled={sending} onClick={onClose}>Cancel</button>
          <button type="submit" className="primary" disabled={sending}>
            {sending ? <Loader2 size={15} className="seller-spin" /> : <Megaphone size={15} />}
            {sending ? "Sending..." : "Send announcement"}
          </button>
        </footer>
      </form>
    </div>
  );
}
