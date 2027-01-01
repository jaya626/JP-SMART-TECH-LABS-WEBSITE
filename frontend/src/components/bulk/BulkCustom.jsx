import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Box, MessageSquareText } from "lucide-react";

import useAuthSession from "../../hooks/useAuthSession";
import { isSignedIn } from "../../services/api";
import CustomizationSection from "../customization/CustomizationSection";
import BulkDetailsForm from "./BulkDetailsForm";
import { BULK_MAX_QUANTITY, BULK_MIN_QUANTITY } from "./bulkOrder";

const WAYS = [
  { id: "design", icon: Box, title: "I have a 3D design", text: "Upload STL files, choose the print options and see an estimate" },
  { id: "idea", icon: MessageSquareText, title: "I have an idea", text: "Describe it, or send a reference photo or video" },
];

// Customised products in bulk: the customise tool for 3D files, or a form for
// words, photos and videos.
export default function BulkCustom() {
  const location = useLocation();
  const session = useAuthSession();
  const [way, setWay] = useState("design");

  return (
    <div className="bulk-custom">
      <div className="bulk-ways" role="group" aria-label="How do you want to start?">
        {WAYS.map(({ id, icon: Icon, title, text }) => (
          <button key={id} type="button" aria-pressed={way === id} onClick={() => setWay(id)}>
            <Icon size={20} aria-hidden="true" />
            <span><strong>{title}</strong><small>{text}</small></span>
          </button>
        ))}
      </div>

      {/* Kept while the other way is open, so added files are not lost */}
      <div hidden={way !== "design"}>
        {!isSignedIn(session) && (
          <p className="bulk-login-hint">
            <Link to="/login" state={{ from: location }}>Log in</Link> before you add files, so you can send them when you are done.
          </p>
        )}
        <CustomizationSection
          heading="Price your bulk print"
          startQuantity={BULK_MIN_QUANTITY}
          maxQuantity={BULK_MAX_QUANTITY}
          quoteLabel="Request bulk price"
          renderQuote={({ files, getPicture, defaults, close }) => (
            <BulkDetailsForm
              kind="models"
              models={files}
              getPicture={getPicture}
              defaults={{ ...defaults, title: defaults.title.replace(/^3D print:/, "Bulk order:") }}
              onBack={close}
            />
          )}
        />
      </div>

      <section className="bulk-panel bulk-idea" hidden={way !== "idea"} aria-labelledby="bulk-idea-title">
        <h2 id="bulk-idea-title">Tell us what you want made</h2>
        <p>No 3D file needed. We read your request and reply with a quotation.</p>
        <BulkDetailsForm kind="idea" />
      </section>
    </div>
  );
}
