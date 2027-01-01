import { customizationItems } from "../../utils/customization";
import "../../styles/customization-fields.css";

// The customer's own details on a cart, checkout or order line.
export default function CustomizationDetails({ customization }) {
  const items = customizationItems(customization);
  if (customization?.quotation) {
    return <p className="customization-quotation">From quotation {customization.quotation.requestNumber}</p>;
  }
  if (items.length === 0) return null;

  return (
    <ul className="customization-details">
      {items.map((item) => (
        <li key={item.field_id}>
          {item.type === "image" && item.preview_url && <img src={item.preview_url} alt="" />}
          <p>
            <b>{item.label}:</b> {item.value || item.name}
          </p>
        </li>
      ))}
    </ul>
  );
}
