import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

// A button that opens a list to pick one option from (shop category and sort).
// options: [{ value, label }]. summary: the choice, shown on the button.
export default function ShopMenu({ icon: Icon, label, summary = "", options, value, onChange }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const button = useRef(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => {
      if (!root.current?.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div
      className="shop-menu"
      ref={root}
      onBlur={(event) => {
        // Tabbing out closes it; a click elsewhere is handled above.
        if (event.relatedTarget && !root.current.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        type="button"
        ref={button}
        className={`shop-menu-button${summary ? " has-choice" : ""}`}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => setOpen((current) => !current)}
      >
        <Icon size={17} aria-hidden="true" />
        <span>{summary ? <><small>{label}: </small><b>{summary}</b></> : label}</span>
        <ChevronDown size={16} className="shop-menu-arrow" aria-hidden="true" />
      </button>

      {open && (
        <ul className="shop-menu-list" id={listId} aria-label={label}>
          {options.map((option) => (
            <li key={option.value}>
              <button
                type="button"
                aria-pressed={option.value === value}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                  button.current?.focus();
                }}
              >
                {option.label}
                {option.value === value && <Check size={16} aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
