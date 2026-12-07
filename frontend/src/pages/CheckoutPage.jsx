
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import {
  MapPin,
  ShieldCheck,
  Tag,
  ArrowLeft,
  LockKeyhole,
  User,
  Phone,
  Mail,
  PackageCheck,
  CheckCircle2,
  LocateFixed,
  LoaderCircle,
  AlertCircle,
} from "lucide-react";

import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";

import { getCart } from "../services/cartService";
import { getProductById } from "../services/productService";

import "../styles/checkout.css";

/* =========================================
   HELPERS
========================================= */

const formatPrice = (price) =>
  `â‚¹${Number(price).toLocaleString("en-IN")}`;

const initialAddress = {
  fullName: "",
  phone: "",
  email: "",
  address: "",
  addressLine2: "",
  city: "",
  state: "",
  pincode: "",
};

/* =========================================
   CHECKOUT PAGE
========================================= */

export default function CheckoutPage() {
  /* CUSTOMER BACKEND CART */

  const [items, setItems] = useState([]);
  const [cartLoading, setCartLoading] = useState(true);
  const [cartError, setCartError] = useState("");

  useEffect(() => {
    let isMounted = true;

    const fetchCustomerCart = async () => {
      try {
        setCartLoading(true);
        setCartError("");

        const cart = await getCart();
        const cartItems = Array.isArray(cart?.items) ? cart.items : [];

        const normalizedItems = await Promise.all(
          cartItems.map(async (cartItem) => {
            const product = cartItem.products || {};
            let image = null;

            try {
              const response = await getProductById(cartItem.product_id);
              const details =
                response?.data?.data ||
                response?.data ||
                response;

              const images = details?.product_images || [];
              const primaryImage =
                images.find((item) => item.is_primary) || images[0];

              image =
                primaryImage?.public_url ||
                primaryImage?.image_url ||
                primaryImage?.url ||
                details?.image_url ||
                null;
            } catch (productError) {
              console.warn("Unable to fetch checkout product image:", productError);
            }

            return {
              id: cartItem.id,
              productId: cartItem.product_id,
              name: product.name || "Untitled Product",
              quantity: Number(cartItem.quantity || 1),
              // Current price from the cart API (matches the cart page).
              price:
                Number(
                  cartItem.unit_price_paise ??
                    cartItem.price_at_addition_paise ??
                    0
                ) / 100,
              image,
            };
          })
        );

        if (isMounted) setItems(normalizedItems);
      } catch (error) {
        console.error("Checkout cart error:", error);
        if (isMounted) {
          setCartError(error?.message || "Unable to load your cart.");
        }
      } finally {
        if (isMounted) setCartLoading(false);
      }
    };

    fetchCustomerCart();

    return () => {
      isMounted = false;
    };
  }, []);

  /* STATES */

  const [address, setAddress] = useState(initialAddress);

  const [savedAddress, setSavedAddress] = useState(null);

  const [showAddressForm, setShowAddressForm] = useState(true);

  const [locationLoading, setLocationLoading] = useState(false);

  const [locationError, setLocationError] = useState("");

  const [coupon, setCoupon] = useState("");

  const [couponMessage, setCouponMessage] = useState("");

  const [message, setMessage] = useState("");

  const [messageType, setMessageType] = useState("");

  /* =========================================
     CART PRODUCTS
  ========================================= */

  const cartProducts = useMemo(() => items, [items]);

  /* =========================================
     PRICE CALCULATIONS
  ========================================= */

  const subtotal = cartProducts.reduce(
    (total, item) =>
      total + item.price * item.quantity,
    0
  );

  const totalItems = cartProducts.reduce(
    (total, item) =>
      total + item.quantity,
    0
  );

  // Shipping will be connected to the backend later.
  const shipping = 0;

  // Coupon validation will be connected to the backend later.
  const discount = 0;

  const total = subtotal + shipping - discount;

  /* =========================================
     INPUT HANDLING
  ========================================= */

  const handleChange = (e) => {
    const { name, value } = e.target;

    setAddress((prev) => ({
      ...prev,
      [name]: value,
    }));

    setMessage("");
  };

  /* =========================================
     LIVE LOCATION
  ========================================= */

  const handleLiveLocation = () => {
    setLocationError("");

    if (!navigator.geolocation) {
      setLocationError(
        "Your browser does not support location services."
      );
      return;
    }

    setLocationLoading(true);

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;

        try {
          const url =
            `https://nominatim.openstreetmap.org/reverse` +
            `?format=jsonv2&lat=${latitude}&lon=${longitude}`;

          const response = await fetch(url);

          if (!response.ok) {
            throw new Error("Address lookup failed");
          }

          const data = await response.json();

          const place = data.address || {};

          const street = [
            place.house_number,
            place.road,
            place.neighbourhood,
            place.suburb,
            place.residential,
          ]
            .filter(Boolean)
            .join(", ");

          const city =
            place.city ||
            place.town ||
            place.village ||
            place.municipality ||
            place.county ||
            "";

          const postcode = String(place.postcode || "")
            .replace(/\D/g, "")
            .slice(0, 6);

          setAddress((prev) => ({
            ...prev,
            address:
              street ||
              data.display_name ||
              prev.address,
            city: city || prev.city,
            state: place.state || prev.state,
            pincode: postcode || prev.pincode,
          }));

          setLocationError("");

        } catch (error) {
          console.error("Location error:", error);

          setLocationError(
            "Unable to retrieve your address. Please enter it manually."
          );
        } finally {
          setLocationLoading(false);
        }
      },

      (error) => {
        setLocationLoading(false);

        if (error.code === error.PERMISSION_DENIED) {
          setLocationError(
            "Location permission denied. Please allow location access."
          );
        } else if (error.code === error.TIMEOUT) {
          setLocationError(
            "Location request timed out. Please try again."
          );
        } else {
          setLocationError(
            "Unable to detect location. Please try again."
          );
        }
      },

      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  };

  /* =========================================
     SAVE ADDRESS
  ========================================= */

  const handleSaveAddress = (e) => {
    e.preventDefault();

    setMessage("");
    setMessageType("");

    const name = address.fullName.trim();
    const phone = address.phone.trim();
    const email = address.email.trim();
    const street = address.address.trim();
    const city = address.city.trim();
    const state = address.state.trim();
    const pincode = address.pincode.trim();

    if (name.length < 2) {
      setMessage("Please enter a valid full name.");
      setMessageType("error");
      return;
    }

    if (!/^[6-9]\d{9}$/.test(phone)) {
      setMessage("Enter a valid 10-digit Indian mobile number.");
      setMessageType("error");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setMessage("Please enter a valid email address.");
      setMessageType("error");
      return;
    }

    if (street.length < 5) {
      setMessage("Please enter your complete delivery address.");
      setMessageType("error");
      return;
    }

    if (city.length < 2 || state.length < 2) {
      setMessage("Please enter a valid city and state.");
      setMessageType("error");
      return;
    }

    if (!/^[1-9]\d{5}$/.test(pincode)) {
      setMessage("Please enter a valid 6-digit Indian pincode.");
      setMessageType("error");
      return;
    }

    setSavedAddress({
      ...address,
      fullName: name,
      phone,
      email,
      address: street,
      city,
      state,
      pincode,
    });

    setShowAddressForm(false);
    setMessage("Delivery address saved successfully.");
    setMessageType("success");
  };

  /* =========================================
     EDIT ADDRESS
  ========================================= */

  const handleEditAddress = () => {
    setAddress({ ...savedAddress });
    setShowAddressForm(true);
    setMessage("");
    setMessageType("");
  };

  /* =========================================
     COUPON
  ========================================= */

  const handleCoupon = () => {
    if (!coupon.trim()) {
      setCouponMessage("Please enter a coupon code.");
      return;
    }

    setCouponMessage(
      "Coupon validation is not available yet."
    );
  };

  /* =========================================
     PLACE ORDER
  ========================================= */

  const handlePlaceOrder = (e) => {
    e.preventDefault();

    if (!savedAddress) {
      setMessage("Please save your delivery address first.");
      setMessageType("error");
      return;
    }

    setMessage(
      "Address verified. Payment and order creation will be enabled after backend integration."
    );

    setMessageType("success");
  };

  /* =========================================
     EMPTY CART
  ========================================= */

  if (cartLoading) {
    return (
      <>
        <Navbar />
        <main className="jp-checkout-page">
          <section className="jp-checkout-empty">
            <LoaderCircle size={32} className="jp-location-spinner" />
            <h2>Loading Your Cart...</h2>
            <p>Please wait while we retrieve your cart.</p>
          </section>
        </main>
        <Footer />
      </>
    );
  }

  if (cartError) {
    return (
      <>
        <Navbar />
        <main className="jp-checkout-page">
          <section className="jp-checkout-empty">
            <AlertCircle size={32} />
            <h2>Unable to Load Your Cart</h2>
            <p>{cartError}</p>
            <button
              type="button"
              className="jp-checkout-shop-btn"
              onClick={() => window.location.reload()}
            >
              Try Again
            </button>
          </section>
        </main>
        <Footer />
      </>
    );
  }

  if (cartProducts.length === 0) {
    return (
      <>
        <Navbar />

        <main className="jp-checkout-page">
          <section className="jp-checkout-empty">

            <div className="jp-checkout-empty-icon">
              <PackageCheck size={38} />
            </div>

            <h2>Your Cart is Empty</h2>

            <p>
              Add some products before proceeding to checkout.
            </p>

            <Link
              to="/shop"
              className="jp-checkout-shop-btn"
            >
              Explore Products
            </Link>

          </section>
        </main>

        <Footer />
      </>
    );
  }

  /* =========================================
     MAIN RENDER
  ========================================= */

  return (
    <>
      <Navbar />

      <main className="jp-checkout-page">

        <div className="jp-checkout-container">

          {/* PAGE HEADER */}

          <header className="jp-checkout-header">

            <div>
              <span className="jp-checkout-eyebrow">
                JP SMART TECH LABS CHECKOUT
              </span>

              <h1>Complete Your Order</h1>

              <p>
                Enter your delivery details and review your order.
              </p>
            </div>

            <Link
              to="/cart"
              className="jp-checkout-back"
            >
              <ArrowLeft size={15} />
              Back to Cart
            </Link>

          </header>

          {/* MAIN CHECKOUT LAYOUT */}

          <div className="jp-checkout-layout">

            {/* =================================
                LEFT SECTION
            ================================= */}

            <section className="jp-checkout-left">

              {/* DELIVERY ADDRESS */}

              <div className="jp-checkout-card">

                <div className="jp-checkout-section-heading">

                  <div className="jp-checkout-section-icon">
                    <MapPin size={19} />
                  </div>

                  <div>
                    <h2>Delivery Address</h2>

                    <p>
                      Select where you would like your order delivered.
                    </p>
                  </div>

                </div>

                <div className="jp-checkout-card-divider" />

                {/* SAVED ADDRESS */}

                {savedAddress && !showAddressForm && (

                  <div className="jp-saved-address">

                    <div className="jp-saved-address-top">

                      <div>
                        <CheckCircle2 size={16} />
                        <strong>Delivery Address Saved</strong>
                      </div>

                      <button
                        type="button"
                        onClick={handleEditAddress}
                      >
                        Edit
                      </button>

                    </div>

                    <h3>{savedAddress.fullName}</h3>

                    <p>{savedAddress.phone}</p>

                    <p>{savedAddress.email}</p>

                    <p>{savedAddress.address}</p>

                    {savedAddress.addressLine2 && (
                      <p>{savedAddress.addressLine2}</p>
                    )}

                    <p>
                      {savedAddress.city},{" "}
                      {savedAddress.state} -{" "}
                      {savedAddress.pincode}
                    </p>

                  </div>
                )}

                {/* ADDRESS FORM */}

                {showAddressForm && (

                  <form
                    className="jp-address-form"
                    onSubmit={handleSaveAddress}
                    noValidate
                  >

                    {/* FORM HEADING */}

                    <div className="jp-address-form-heading">

                      <div>
                        <h3>Add New Address</h3>

                        <p>
                          Enter your delivery information.
                        </p>
                      </div>

                      <button
                        type="button"
                        className="jp-live-location-btn"
                        onClick={handleLiveLocation}
                        disabled={locationLoading}
                      >
                        {locationLoading ? (
                          <LoaderCircle
                            size={14}
                            className="jp-location-spinner"
                          />
                        ) : (
                          <LocateFixed size={14} />
                        )}

                        {locationLoading
                          ? "Detecting..."
                          : "Use Live Location"}
                      </button>

                    </div>

                    {locationError && (
                      <p
                        className="jp-location-error"
                        role="alert"
                      >
                        <AlertCircle size={14} />
                        {locationError}
                      </p>
                    )}

                    {/* NAME AND PHONE */}

                    <div className="jp-form-grid">

                      <div className="jp-form-group">

                        <label htmlFor="fullName">
                          Full Name
                        </label>

                        <div className="jp-input-wrapper">

                          <User size={15} />

                          <input
                            id="fullName"
                            name="fullName"
                            type="text"
                            placeholder="Enter your full name"
                            value={address.fullName}
                            onChange={handleChange}
                            autoComplete="name"
                            minLength={2}
                            maxLength={60}
                            required
                          />

                        </div>
                      </div>

                      <div className="jp-form-group">

                        <label htmlFor="phone">
                          Phone Number
                        </label>

                        <div className="jp-input-wrapper">

                          <Phone size={15} />

                          <input
                            id="phone"
                            name="phone"
                            type="tel"
                            placeholder="10-digit mobile number"
                            value={address.phone}
                            onChange={handleChange}
                            autoComplete="tel"
                            inputMode="numeric"
                            pattern="[6-9][0-9]{9}"
                            maxLength={10}
                            title="Enter a valid 10-digit Indian mobile number"
                            required
                          />

                        </div>
                      </div>

                    </div>

                    {/* EMAIL */}

                    <div className="jp-form-group">

                      <label htmlFor="email">
                        Email Address
                      </label>

                      <div className="jp-input-wrapper">

                        <Mail size={15} />

                        <input
                          id="email"
                          name="email"
                          type="email"
                          placeholder="Enter your email address"
                          value={address.email}
                          onChange={handleChange}
                          autoComplete="email"
                          maxLength={100}
                          required
                        />

                      </div>
                    </div>

                    {/* ADDRESS */}

                    <div className="jp-form-group">

                      <label htmlFor="address">
                        Address
                      </label>

                      <div className="jp-input-wrapper jp-textarea-wrapper">

                        <MapPin size={15} />

                        <textarea
                          id="address"
                          name="address"
                          placeholder="House / Flat / Street / Area"
                          value={address.address}
                          onChange={handleChange}
                          autoComplete="street-address"
                          minLength={5}
                          maxLength={200}
                          rows={3}
                          required
                        />

                      </div>
                    </div>

                    {/* ADDRESS LINE 2 */}

                    <div className="jp-form-group">

                      <label htmlFor="addressLine2">
                        Address Line 2 (Optional)
                      </label>

                      <input
                        className="jp-plain-input"
                        id="addressLine2"
                        name="addressLine2"
                        type="text"
                        placeholder="Apartment, landmark, etc."
                        value={address.addressLine2}
                        onChange={handleChange}
                        maxLength={120}
                      />

                    </div>

                    {/* CITY AND STATE */}

                    <div className="jp-form-grid">

                      <div className="jp-form-group">

                        <label htmlFor="city">
                          City
                        </label>

                        <input
                          className="jp-plain-input"
                          id="city"
                          name="city"
                          type="text"
                          placeholder="City"
                          value={address.city}
                          onChange={handleChange}
                          autoComplete="address-level2"
                          minLength={2}
                          maxLength={60}
                          required
                        />

                      </div>

                      <div className="jp-form-group">

                        <label htmlFor="state">
                          State
                        </label>

                        <input
                          className="jp-plain-input"
                          id="state"
                          name="state"
                          type="text"
                          placeholder="State"
                          value={address.state}
                          onChange={handleChange}
                          autoComplete="address-level1"
                          minLength={2}
                          maxLength={60}
                          required
                        />

                      </div>

                    </div>

                    {/* PINCODE */}

                    <div className="jp-form-group jp-pincode-group">

                      <label htmlFor="pincode">
                        Pincode
                      </label>

                      <input
                        className="jp-plain-input"
                        id="pincode"
                        name="pincode"
                        type="text"
                        inputMode="numeric"
                        placeholder="6-digit pincode"
                        value={address.pincode}
                        onChange={handleChange}
                        autoComplete="postal-code"
                        pattern="[1-9][0-9]{5}"
                        maxLength={6}
                        required
                      />

                    </div>

                    {/* SAVE ADDRESS */}

                    <button
                      type="submit"
                      className="jp-save-address-btn"
                    >
                      <CheckCircle2 size={14} />
                      Save Address
                    </button>

                  </form>
                )}

              </div>

              {/* =================================
                  COUPON SECTION
              ================================= */}

              <div className="jp-checkout-card jp-coupon-card">

                <div className="jp-checkout-section-heading">

                  <div className="jp-checkout-section-icon">
                    <Tag size={18} />
                  </div>

                  <div>
                    <h2>Coupon</h2>
                    <p>Have a coupon code?</p>
                  </div>

                </div>

                <div className="jp-coupon-form">

                  <input
                    type="text"
                    placeholder="Enter coupon code"
                    value={coupon}
                    onChange={(e) => {
                      setCoupon(e.target.value.toUpperCase());
                      setCouponMessage("");
                    }}
                  />

                  <button
                    type="button"
                    onClick={handleCoupon}
                    disabled={!coupon.trim()}
                  >
                    Apply
                  </button>

                </div>

                {couponMessage && (
                  <p className="jp-coupon-message">
                    {couponMessage}
                  </p>
                )}

              </div>

            </section>

            {/* =================================
                RIGHT SECTION - ORDER SUMMARY
            ================================= */}

            <aside className="jp-checkout-summary">

              <div className="jp-checkout-summary-heading">

                <h2>Your Order</h2>

                <span>
                  {totalItems}{" "}
                  {totalItems === 1 ? "Item" : "Items"}
                </span>

              </div>

              {/* PRODUCTS */}

              <div className="jp-checkout-products">

                {cartProducts.map((item) => (

                  <div
                    className="jp-checkout-product"
                    key={item.id}
                  >

                    <div className="jp-checkout-product-image">

                      {item.image ? (
                        <img
                          src={item.image}
                          alt={item.name}
                        />
                      ) : (
                        <PackageCheck size={23} />
                      )}

                    </div>

                    <div className="jp-checkout-product-info">

                      <h3>{item.name}</h3>

                      <p>Qty: {item.quantity}</p>

                    </div>

                    <strong>
                      {formatPrice(item.price * item.quantity)}
                    </strong>

                  </div>

                ))}

              </div>

              <div className="jp-checkout-summary-divider" />

              {/* SUBTOTAL */}

              <div className="jp-checkout-price-row">

                <span>Subtotal</span>

                <strong>
                  {formatPrice(subtotal)}
                </strong>

              </div>

              {/* SHIPPING */}

              <div className="jp-checkout-price-row">

                <span>Shipping</span>

                <strong>
                  To be confirmed
                </strong>

              </div>

              {/* DISCOUNT */}

              {discount > 0 && (

                <div className="jp-checkout-price-row jp-discount-row">

                  <span>Discount</span>

                  <strong>
                    -{formatPrice(discount)}
                  </strong>

                </div>

              )}

              <div className="jp-checkout-summary-divider" />

              {/* TOTAL */}

              <div className="jp-checkout-total">

                <span>Total</span>

                <strong>
                  {formatPrice(total)}
                </strong>

              </div>

              <p className="jp-checkout-shipping-note">
                Final shipping charges will be confirmed before payment.
              </p>

              {/* PLACE ORDER */}

              <form onSubmit={handlePlaceOrder}>

                <button
                  type="submit"
                  className="jp-place-order-btn"
                >
                  <LockKeyhole size={15} />
                  Place Order
                </button>

              </form>

              {/* FEEDBACK MESSAGE */}

              {message && (

                <div
                  className={`jp-checkout-message ${messageType}`}
                  role="status"
                >
                  {message}
                </div>

              )}

              {/* SECURITY */}

              <div className="jp-checkout-security">

                <ShieldCheck size={17} />

                <span>
                  Your information is securely protected.
                </span>

              </div>

              <div className="jp-checkout-trust">

                <PackageCheck size={15} />

                <span>
                  Quality assured products
                </span>

              </div>

            </aside>

          </div>

        </div>

      </main>

      <Footer />
    </>
  );
}


