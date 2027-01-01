import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import {
  MapPin,
  ShieldCheck,
  Tag,
  ArrowLeft,
  LockKeyhole,
  User,
  Phone,
  PackageCheck,
  CheckCircle2,
  LocateFixed,
  LoaderCircle,
  AlertCircle,
  Plus,
  Wallet,
  Banknote,
  CreditCard,
  Truck,
  X,
} from "lucide-react";

import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";

import { getCart } from "../services/cartService";
import CustomizationDetails from "../components/common/CustomizationDetails";
import { getAddresses, createAddress } from "../services/accountService";
import {
  getCheckoutQuote,
  placeOrder,
  verifyOnlinePayment,
  cancelOnlinePayment,
  loadRazorpay,
} from "../services/checkoutService";
import { getApiErrorMessage } from "../services/api";
import useShopCountsStore from "../store/shopCountsStore";

import "../styles/checkout.css";
import { formatRupeeAmount } from "../utils/money";

/* =========================================
   HELPERS
========================================= */

const formatPaise = (paise) =>
  `₹${formatRupeeAmount(Number(paise || 0) / 100)}`;

const emptyAddress = {
  fullName: "",
  phone: "",
  addressLine1: "",
  addressLine2: "",
  landmark: "",
  city: "",
  state: "",
  postalCode: "",
  latitude: null,
  longitude: null,
};

const describeAddress = (address) =>
  [
    address.address_line1,
    address.address_line2,
    address.landmark,
    `${address.city}, ${address.state} - ${address.postal_code}`,
  ]
    .filter(Boolean)
    .join(", ");

const deliveryEstimate = (zone) => {
  if (!zone) return "";
  if (zone.min_days === zone.max_days) return `Delivery in about ${zone.max_days} day${zone.max_days === 1 ? "" : "s"}`;
  return `Delivery in ${zone.min_days}–${zone.max_days} days`;
};

/* =========================================
   CHECKOUT PAGE
========================================= */

export default function CheckoutPage() {
  const navigate = useNavigate();
  const setCartCount = useShopCountsStore((state) => state.setCartCount);

  /* PAGE DATA */
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [cartImages, setCartImages] = useState({});
  const imageOf = (item) =>
    item.product_id
      ? cartImages[item.product_id]
      : cartImages[`${item.cart_item_id}:${quote.items.filter((other) => other.cart_item_id === item.cart_item_id).indexOf(item)}`];
  const [addresses, setAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState(null);

  /* QUOTE (server-side prices) */
  const [quote, setQuote] = useState(null);
  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState("");
  const quoteRequest = useRef(0);

  /* ADDRESS FORM */
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [address, setAddress] = useState(emptyAddress);
  const [savingAddress, setSavingAddress] = useState(false);
  const [addressError, setAddressError] = useState("");
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState("");

  /* COUPON */
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState("");
  const [couponMessage, setCouponMessage] = useState({ type: "", text: "" });

  /* PAYMENT */
  const [paymentMethod, setPaymentMethod] = useState("");
  const [notes, setNotes] = useState("");
  const [placing, setPlacing] = useState(false);
  const [message, setMessage] = useState({ type: "", text: "" });
  const [placedOrder, setPlacedOrder] = useState(null);

  const selectedAddress = useMemo(
    () => addresses.find((item) => item.id === selectedAddressId) || null,
    [addresses, selectedAddressId]
  );

  /* =========================================
     LOAD CART, ADDRESSES
  ========================================= */

  const loadPage = useCallback(async () => {
    setLoading(true);
    setLoadError("");

    try {
      const [cart, savedAddresses] = await Promise.all([getCart(), getAddresses()]);

      // Product images by product, from the cart response.
      const images = {};
      for (const item of cart?.items || []) {
        const image = item.products?.product_images?.[0];
        if (image?.image_url) images[item.product_id] = image.image_url;
        // A quotation's pictures, in the order of its lines
        item.quotation?.lines.forEach((line, index) => { images[`${item.id}:${index}`] = line.image_url; });
      }
      setCartImages(images);

      setAddresses(savedAddresses);
      const preferred = savedAddresses.find((item) => item.is_default) || savedAddresses[0] || null;
      setSelectedAddressId(preferred?.id || null);
      setShowAddressForm(savedAddresses.length === 0);
    } catch (error) {
      setLoadError(getApiErrorMessage(error, "Unable to load your cart."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPage();
  }, [loadPage]);

  /* =========================================
     PRICE THE CART (re-run when address or coupon changes)
  ========================================= */

  const refreshQuote = useCallback(
    async (couponCode = appliedCoupon) => {
      const requestId = ++quoteRequest.current;
      setQuoting(true);

      try {
        const data = await getCheckoutQuote({
          postalCode: selectedAddress?.postal_code,
          city: selectedAddress?.city,
          state: selectedAddress?.state,
          couponCode: couponCode || undefined,
        });

        if (requestId !== quoteRequest.current) return null;
        setQuote(data);
        setQuoteError("");
        return data;
      } catch (error) {
        if (requestId === quoteRequest.current) {
          const text = getApiErrorMessage(error, "Unable to price your cart.");
          setQuoteError(text);
          setMessage({ type: "error", text });
        }
        return null;
      } finally {
        if (requestId === quoteRequest.current) setQuoting(false);
      }
    },
    [selectedAddress, appliedCoupon]
  );

  useEffect(() => {
    if (!loading && !loadError && !placedOrder) refreshQuote();
  }, [loading, loadError, placedOrder, refreshQuote]);

  // Keep the chosen payment method valid for the current quote.
  useEffect(() => {
    if (!quote) return;
    const available = [
      ...(quote.online_available ? ["online"] : []),
      ...(quote.cod_available ? ["cod"] : []),
    ];
    if (!available.includes(paymentMethod)) setPaymentMethod(available[0] || "");
  }, [quote, paymentMethod]);

  /* =========================================
     ADDRESS FORM
  ========================================= */

  const handleChange = (event) => {
    const { name, value } = event.target;
    setAddress((previous) => ({ ...previous, [name]: value }));
    setAddressError("");
  };

  const handleLiveLocation = () => {
    setLocationError("");

    if (!navigator.geolocation) {
      setLocationError("Your browser does not support location services.");
      return;
    }

    setLocationLoading(true);

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;

        try {
          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`
          );
          if (!response.ok) throw new Error("Address lookup failed");

          const data = await response.json();
          const place = data.address || {};

          const street = [place.house_number, place.road, place.neighbourhood, place.suburb, place.residential]
            .filter(Boolean)
            .join(", ");
          const city = place.city || place.town || place.village || place.municipality || place.county || "";
          const postcode = String(place.postcode || "").replace(/\D/g, "").slice(0, 6);

          setAddress((previous) => ({
            ...previous,
            addressLine1: street || data.display_name || previous.addressLine1,
            city: city || previous.city,
            state: place.state || previous.state,
            postalCode: postcode || previous.postalCode,
            latitude: Number(latitude.toFixed(6)),
            longitude: Number(longitude.toFixed(6)),
          }));
        } catch {
          setLocationError("Unable to retrieve your address. Please enter it manually.");
        } finally {
          setLocationLoading(false);
        }
      },
      (error) => {
        setLocationLoading(false);
        if (error.code === error.PERMISSION_DENIED) {
          setLocationError("Location permission denied. Please allow location access.");
        } else if (error.code === error.TIMEOUT) {
          setLocationError("Location request timed out. Please try again.");
        } else {
          setLocationError("Unable to detect location. Please try again.");
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const handleSaveAddress = async (event) => {
    event.preventDefault();
    setAddressError("");

    const value = {
      fullName: address.fullName.trim(),
      phone: address.phone.replace(/[\s-]/g, ""),
      addressLine1: address.addressLine1.trim(),
      addressLine2: address.addressLine2.trim(),
      landmark: address.landmark.trim(),
      city: address.city.trim(),
      state: address.state.trim(),
      postalCode: address.postalCode.trim(),
    };

    if (value.fullName.length < 2) return setAddressError("Please enter a valid full name.");
    if (!/^(\+91)?[6-9]\d{9}$/.test(value.phone)) return setAddressError("Enter a valid 10-digit Indian mobile number.");
    if (value.addressLine1.length < 5) return setAddressError("Please enter your complete delivery address.");
    if (value.city.length < 2 || value.state.length < 2) return setAddressError("Please enter a valid city and state.");
    if (!/^[1-9]\d{5}$/.test(value.postalCode)) return setAddressError("Please enter a valid 6-digit PIN code.");

    setSavingAddress(true);

    try {
      const saved = await createAddress({
        ...value,
        addressType: "home",
        isDefault: addresses.length === 0,
        ...(address.latitude !== null ? { latitude: address.latitude, longitude: address.longitude } : {}),
      });

      const updated = await getAddresses();
      setAddresses(updated);
      setSelectedAddressId(saved?.id || updated[0]?.id || null);
      setShowAddressForm(false);
      setAddress(emptyAddress);
    } catch (error) {
      setAddressError(getApiErrorMessage(error, "Unable to save the address."));
    } finally {
      setSavingAddress(false);
    }
  };

  /* =========================================
     COUPON
  ========================================= */

  const handleCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponMessage({ type: "error", text: "Please enter a coupon code." });
      return;
    }

    const data = await refreshQuote(code);
    if (!data) return;

    if (data.coupon) {
      setAppliedCoupon(code);
      setCouponMessage({ type: "success", text: `Coupon applied. You save ${formatPaise(data.discount_paise)}.` });
    } else {
      setAppliedCoupon("");
      setCouponMessage({ type: "error", text: data.coupon_error || "This coupon code is not valid." });
    }
  };

  const removeCoupon = () => {
    setAppliedCoupon("");
    setCouponInput("");
    setCouponMessage({ type: "", text: "" });
  };

  /* =========================================
     PLACE ORDER
  ========================================= */

  const finishOrder = (order) => {
    setCartCount(0);
    setPlacedOrder(order);
    navigate("/payment-success", {
      replace: true,
      state: {
        order: {
          order_number: order.order_number,
          total_paise: order.total_paise,
          payment_method: paymentMethod,
        },
        // What the thank you page shows; the cart is empty by then.
        summary: {
          items: quote.items.map((item) => ({
            name: item.product_name,
            quantity: item.quantity,
            material: item.material_name,
            image: imageOf(item),
            total_paise: item.line_total_paise,
          })),
          subtotal_paise: quote.subtotal_paise,
          discount_paise: quote.discount_paise,
          coupon: quote.coupon?.code,
          shipping_paise: quote.shipping_paise,
          delivery: deliveryEstimate(quote.zone),
          address: {
            name: selectedAddress.full_name,
            phone: selectedAddress.phone,
            text: describeAddress(selectedAddress),
          },
          placedAt: new Date().toISOString(),
        },
      },
    });
  };

  const payOnline = async (order) => {
    let Razorpay;
    try {
      Razorpay = await loadRazorpay();
    } catch {
      // Release the reserved stock straight away instead of at the next checkout.
      await cancelOnlinePayment(order.order_id).catch(() => {});
      return { paid: false, error: "The payment window could not load. Check your connection and try again." };
    }
    const payment = order.payment;

    return new Promise((resolve) => {
      let settled = false;
      const settle = (value) => {
        if (!settled) {
          settled = true;
          resolve(value);
        }
      };

      const gateway = new Razorpay({
        key: payment.key_id,
        order_id: payment.razorpay_order_id,
        amount: payment.amount_paise,
        currency: payment.currency,
        name: payment.name,
        description: payment.description,
        prefill: payment.prefill,
        theme: { color: "#FF5500" },
        handler: async (response) => {
          try {
            await verifyOnlinePayment(order.order_id, {
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            settle({ paid: true });
          } catch (error) {
            settle({ paid: false, verifyFailed: true, error: getApiErrorMessage(error, "Payment could not be verified.") });
          }
        },
        modal: {
          ondismiss: async () => {
            try {
              await cancelOnlinePayment(order.order_id);
            } catch {
              // The next checkout cancels it anyway.
            }
            settle({ paid: false, error: "Payment was cancelled. Your cart is still here, so you can try again." });
          },
        },
      });

      gateway.on("payment.failed", (response) => {
        // Razorpay keeps the window open so the customer can retry.
        setMessage({
          type: "error",
          text: response?.error?.description || "The payment failed. You can try again in the payment window.",
        });
      });

      gateway.open();
    });
  };

  const handlePlaceOrder = async (event) => {
    event.preventDefault();
    setMessage({ type: "", text: "" });

    if (!selectedAddress) {
      setMessage({ type: "error", text: "Please add or choose a delivery address." });
      return;
    }
    if (!paymentMethod) {
      setMessage({ type: "error", text: "Please choose a payment method." });
      return;
    }

    setPlacing(true);

    try {
      const order = await placeOrder({
        addressId: selectedAddress.id,
        paymentMethod,
        couponCode: appliedCoupon || undefined,
        notes: notes.trim() || undefined,
      });

      if (paymentMethod === "cod") {
        finishOrder(order);
        return;
      }

      const result = await payOnline(order);
      if (result.paid) {
        finishOrder(order);
      } else if (result.verifyFailed) {
        navigate("/payment-failed", {
          state: { orderNumber: order.order_number, totalPaise: order.total_paise, reason: result.error },
        });
      } else {
        setMessage({ type: "error", text: result.error });
        refreshQuote();
      }
    } catch (error) {
      setMessage({ type: "error", text: getApiErrorMessage(error, "Unable to place your order.") });
      refreshQuote();
    } finally {
      setPlacing(false);
    }
  };

  /* =========================================
     PAGE STATES
  ========================================= */

  const shell = (content) => (
    <>
      <Navbar />
      <main className="jp-checkout-page">{content}</main>
      <Footer />
    </>
  );

  if (!loading && !quote && quoteError && !loadError && !placedOrder) {
    return shell(
      <section className="jp-checkout-empty">
        <AlertCircle size={32} />
        <h2>Unable to Load Checkout</h2>
        <p>{quoteError}</p>
        <button type="button" className="jp-checkout-shop-btn" onClick={() => refreshQuote()}>
          Try Again
        </button>
      </section>
    );
  }

  if (loading || (!quote && !loadError && !placedOrder)) {
    return shell(
      <section className="jp-checkout-empty">
        <LoaderCircle size={32} className="jp-location-spinner" />
        <h2>Loading Your Cart...</h2>
        <p>Please wait while we retrieve your cart.</p>
      </section>
    );
  }

  if (loadError) {
    return shell(
      <section className="jp-checkout-empty">
        <AlertCircle size={32} />
        <h2>Unable to Load Your Cart</h2>
        <p>{loadError}</p>
        <button type="button" className="jp-checkout-shop-btn" onClick={loadPage}>
          Try Again
        </button>
      </section>
    );
  }

  // On success the page moves to /payment-success.
  if (placedOrder) return null;

  const items = quote.items || [];
  const problems = quote.problems || [];

  if (items.length === 0 && problems.length === 0) {
    return shell(
      <section className="jp-checkout-empty">
        <div className="jp-checkout-empty-icon">
          <PackageCheck size={38} />
        </div>
        <h2>Your Cart is Empty</h2>
        <p>Add some products before proceeding to checkout.</p>
        <Link to="/shop" className="jp-checkout-shop-btn">
          Explore Products
        </Link>
      </section>
    );
  }

  const totalItems = items.reduce((total, item) => total + Number(item.quantity), 0);
  const undeliverable = Boolean(selectedAddress) && quote.deliverable === false;
  const noPaymentMethod = !quote.online_available && !quote.cod_available;
  // Both modes are always listed; a mode that cannot be used is shown
  // greyed out with the reason.
  const onlineOffReason = quote.online_available
    ? ""
    : quote.online_enabled === false
      ? "Switched off by the store right now."
      : "Online payment is being set up. Please use Cash on Delivery for now.";
  const codOffReason = quote.cod_available
    ? ""
    : quote.cod_enabled === false
      ? "Switched off by the store right now."
      : quote.cod_message || "Not available for this delivery address.";
  const blockedReason = !quote.accept_orders
    ? "The store is not taking orders right now. Please try again later."
    : problems.length > 0
      ? "Please fix the items marked in your cart."
      : !selectedAddress
        ? "Add a delivery address to continue."
        : undeliverable
          ? `Sorry, we do not deliver to PIN code ${selectedAddress.postal_code} yet.`
          : noPaymentMethod
            ? "Neither payment method can be used right now."
            : "";
  const canPlaceOrder = !blockedReason && !placing && !quoting && Boolean(paymentMethod);

  /* =========================================
     MAIN RENDER
  ========================================= */

  return shell(
    <div className="jp-checkout-container">

      {/* PAGE HEADER */}
      <header className="jp-checkout-header">
        <div>
          <span className="jp-checkout-eyebrow">JP SMART TECH LABS CHECKOUT</span>
          <h1>Complete Your Order</h1>
          <p>Choose a delivery address, review your order and pay.</p>
        </div>

        <Link to="/cart" className="jp-checkout-back">
          <ArrowLeft size={15} />
          Back to Cart
        </Link>
      </header>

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
                <p>Select where you would like your order delivered.</p>
              </div>
            </div>

            <div className="jp-checkout-card-divider" />

            {addresses.length > 0 && (
              <div className="jp-address-options" role="radiogroup" aria-label="Delivery address">
                {addresses.map((item) => (
                  <label
                    key={item.id}
                    className={`jp-address-option ${item.id === selectedAddressId ? "selected" : ""}`}
                  >
                    <input
                      type="radio"
                      name="deliveryAddress"
                      value={item.id}
                      checked={item.id === selectedAddressId}
                      onChange={() => setSelectedAddressId(item.id)}
                    />
                    <div>
                      <strong>
                        {item.full_name}
                        {item.is_default && <span className="jp-address-default">Default</span>}
                      </strong>
                      <p>{describeAddress(item)}</p>
                      <p>{item.phone}</p>
                    </div>
                  </label>
                ))}
              </div>
            )}

            {undeliverable && (
              <p className="jp-location-error" role="alert">
                <AlertCircle size={14} />
                We do not deliver to PIN code {selectedAddress.postal_code} yet. Please choose another address.
              </p>
            )}

            {!showAddressForm && (
              <button
                type="button"
                className="jp-add-address-btn"
                onClick={() => {
                  setShowAddressForm(true);
                  setAddressError("");
                }}
              >
                <Plus size={14} />
                Add a New Address
              </button>
            )}

            {/* ADDRESS FORM */}
            {showAddressForm && (
              <form className="jp-address-form" onSubmit={handleSaveAddress} noValidate>
                <div className="jp-address-form-heading">
                  <div>
                    <h3>Add New Address</h3>
                    <p>It will be saved to your account for next time.</p>
                  </div>

                  <button
                    type="button"
                    className="jp-live-location-btn"
                    onClick={handleLiveLocation}
                    disabled={locationLoading}
                  >
                    {locationLoading ? (
                      <LoaderCircle size={14} className="jp-location-spinner" />
                    ) : (
                      <LocateFixed size={14} />
                    )}
                    {locationLoading ? "Detecting..." : "Use Live Location"}
                  </button>
                </div>

                {locationError && (
                  <p className="jp-location-error" role="alert">
                    <AlertCircle size={14} />
                    {locationError}
                  </p>
                )}

                <div className="jp-form-grid">
                  <div className="jp-form-group">
                    <label htmlFor="fullName">Full Name</label>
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
                        maxLength={100}
                        required
                      />
                    </div>
                  </div>

                  <div className="jp-form-group">
                    <label htmlFor="phone">Phone Number</label>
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
                        maxLength={13}
                        required
                      />
                    </div>
                  </div>
                </div>

                <div className="jp-form-group">
                  <label htmlFor="addressLine1">Address</label>
                  <div className="jp-input-wrapper jp-textarea-wrapper">
                    <MapPin size={15} />
                    <textarea
                      id="addressLine1"
                      name="addressLine1"
                      placeholder="House / Flat / Street / Area"
                      value={address.addressLine1}
                      onChange={handleChange}
                      autoComplete="street-address"
                      maxLength={255}
                      rows={3}
                      required
                    />
                  </div>
                </div>

                <div className="jp-form-grid">
                  <div className="jp-form-group">
                    <label htmlFor="addressLine2">Address Line 2 (Optional)</label>
                    <input
                      className="jp-plain-input"
                      id="addressLine2"
                      name="addressLine2"
                      type="text"
                      placeholder="Apartment, floor, etc."
                      value={address.addressLine2}
                      onChange={handleChange}
                      maxLength={255}
                    />
                  </div>

                  <div className="jp-form-group">
                    <label htmlFor="landmark">Landmark (Optional)</label>
                    <input
                      className="jp-plain-input"
                      id="landmark"
                      name="landmark"
                      type="text"
                      placeholder="Near..."
                      value={address.landmark}
                      onChange={handleChange}
                      maxLength={150}
                    />
                  </div>
                </div>

                <div className="jp-form-grid">
                  <div className="jp-form-group">
                    <label htmlFor="city">City</label>
                    <input
                      className="jp-plain-input"
                      id="city"
                      name="city"
                      type="text"
                      placeholder="City"
                      value={address.city}
                      onChange={handleChange}
                      autoComplete="address-level2"
                      maxLength={100}
                      required
                    />
                  </div>

                  <div className="jp-form-group">
                    <label htmlFor="state">State</label>
                    <input
                      className="jp-plain-input"
                      id="state"
                      name="state"
                      type="text"
                      placeholder="State"
                      value={address.state}
                      onChange={handleChange}
                      autoComplete="address-level1"
                      maxLength={100}
                      required
                    />
                  </div>
                </div>

                <div className="jp-form-group jp-pincode-group">
                  <label htmlFor="postalCode">PIN Code</label>
                  <input
                    className="jp-plain-input"
                    id="postalCode"
                    name="postalCode"
                    type="text"
                    inputMode="numeric"
                    placeholder="6-digit PIN code"
                    value={address.postalCode}
                    onChange={handleChange}
                    autoComplete="postal-code"
                    maxLength={6}
                    required
                  />
                </div>

                {addressError && (
                  <p className="jp-location-error" role="alert">
                    <AlertCircle size={14} />
                    {addressError}
                  </p>
                )}

                <div className="jp-address-form-actions">
                  <button type="submit" className="jp-save-address-btn" disabled={savingAddress}>
                    {savingAddress ? <LoaderCircle size={14} className="jp-location-spinner" /> : <CheckCircle2 size={14} />}
                    {savingAddress ? "Saving..." : "Save & Deliver Here"}
                  </button>

                  {addresses.length > 0 && (
                    <button
                      type="button"
                      className="jp-cancel-address-btn"
                      onClick={() => {
                        setShowAddressForm(false);
                        setAddress(emptyAddress);
                        setAddressError("");
                      }}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>

          {/* PAYMENT METHOD */}
          <div className="jp-checkout-card">
            <div className="jp-checkout-section-heading">
              <div className="jp-checkout-section-icon">
                <Wallet size={18} />
              </div>
              <div>
                <h2>Payment Method</h2>
                <p>Choose how you would like to pay.</p>
              </div>
            </div>

            <div className="jp-checkout-card-divider" />

            <div className="jp-payment-options" role="radiogroup" aria-label="Payment method">
              <label
                className={`jp-payment-option ${paymentMethod === "online" ? "selected" : ""} ${
                  onlineOffReason ? "is-disabled" : ""
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="online"
                  checked={paymentMethod === "online"}
                  disabled={Boolean(onlineOffReason)}
                  onChange={() => setPaymentMethod("online")}
                />
                <CreditCard size={18} />
                <div>
                  <strong>Pay Online</strong>
                  <p>UPI, cards, net banking and wallets, secured by Razorpay.</p>
                  {onlineOffReason && <p className="jp-payment-off">{onlineOffReason}</p>}
                </div>
              </label>

              <label
                className={`jp-payment-option ${paymentMethod === "cod" ? "selected" : ""} ${
                  codOffReason ? "is-disabled" : ""
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="cod"
                  checked={paymentMethod === "cod"}
                  disabled={Boolean(codOffReason)}
                  onChange={() => setPaymentMethod("cod")}
                />
                <Banknote size={18} />
                <div>
                  <strong>Cash on Delivery</strong>
                  <p>Your order is placed straight away. Pay in cash or UPI when it arrives.</p>
                  {codOffReason && <p className="jp-payment-off">{codOffReason}</p>}
                </div>
              </label>

              {noPaymentMethod && (
                <p className="jp-location-error">
                  <AlertCircle size={14} />
                  Neither payment method can be used right now. Please contact us to complete your order.
                </p>
              )}
            </div>

            <div className="jp-form-group jp-order-notes">
              <label htmlFor="orderNotes">Order Notes (Optional)</label>
              <textarea
                id="orderNotes"
                className="jp-plain-input"
                rows={2}
                maxLength={500}
                placeholder="Anything we should know about your order or delivery?"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </div>
          </div>

        </section>

        {/* =================================
            RIGHT SECTION - ORDER SUMMARY
        ================================= */}
        <aside className="jp-checkout-summary">
          <div className="jp-checkout-summary-heading">
            <h2>Your Order</h2>
            <span>
              {totalItems} {totalItems === 1 ? "Item" : "Items"}
            </span>
          </div>

          <div className="jp-checkout-products">
            {items.map((item, index) => (
              <div className="jp-checkout-product" key={`${item.cart_item_id}-${index}`}>
                <div className="jp-checkout-product-image">
                  {imageOf(item) ? (
                    <img src={imageOf(item)} alt={item.product_name} />
                  ) : (
                    <PackageCheck size={23} />
                  )}
                </div>
                <div className="jp-checkout-product-info">
                  <h3>{item.product_name}</h3>
                  <p>
                    Qty: {item.quantity}
                    {item.material_name ? ` · ${item.material_name}` : ""}
                  </p>
                  <CustomizationDetails customization={item.customization} />
                </div>
                <strong>{formatPaise(item.line_total_paise)}</strong>
              </div>
            ))}
          </div>

          {problems.length > 0 && (
            <div className="jp-checkout-message error" role="alert">
              {problems.map((problem) => (
                <p key={problem}>{problem}</p>
              ))}
              <Link to="/cart">Update your cart</Link>
            </div>
          )}

          <div className="jp-checkout-summary-divider" />

          <div className="jp-checkout-price-row">
            <span>Subtotal</span>
            <strong>{formatPaise(quote.subtotal_paise)}</strong>
          </div>

          {quote.discount_paise > 0 && (
            <div className="jp-checkout-price-row jp-discount-row">
              <span>Discount{quote.coupon ? ` (${quote.coupon.code})` : ""}</span>
              <strong>-{formatPaise(quote.discount_paise)}</strong>
            </div>
          )}

          <div className="jp-checkout-price-row">
            <span>Shipping</span>
            <strong>
              {undeliverable
                ? "Not available"
                : quote.shipping_paise > 0
                  ? formatPaise(quote.shipping_paise)
                  : "Free"}
            </strong>
          </div>

          {/* COUPON: applied here, just before the total */}
          <div className="jp-summary-coupon">
            <label className="jp-summary-coupon-label" htmlFor="jp-coupon-code">
              <Tag size={14} /> Coupon code
            </label>
            {appliedCoupon && quote.coupon ? (
              <div className="jp-coupon-applied">
                <CheckCircle2 size={16} />
                <span>
                  <strong>{quote.coupon.code}</strong> applied · You save {formatPaise(quote.discount_paise)}
                </span>
                <button type="button" onClick={removeCoupon} aria-label="Remove coupon">
                  <X size={15} />
                </button>
              </div>
            ) : (
              <div className="jp-coupon-form">
                <input
                  id="jp-coupon-code"
                  type="text"
                  placeholder="Enter coupon code"
                  value={couponInput}
                  maxLength={50}
                  onChange={(event) => {
                    setCouponInput(event.target.value.toUpperCase());
                    setCouponMessage({ type: "", text: "" });
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      handleCoupon();
                    }
                  }}
                />
                <button type="button" onClick={handleCoupon} disabled={!couponInput.trim() || quoting}>
                  Apply
                </button>
              </div>
            )}

            {couponMessage.text && (
              <p className={`jp-coupon-message ${couponMessage.type}`}>{couponMessage.text}</p>
            )}
            {appliedCoupon && quote.coupon_error && (
              <p className="jp-coupon-message error">{quote.coupon_error}</p>
            )}
          </div>

          <div className="jp-checkout-summary-divider" />

          <div className="jp-checkout-total">
            <span>Total</span>
            <strong>{formatPaise(quote.total_paise)}</strong>
          </div>

          <p className="jp-checkout-shipping-note">
            {quote.zone ? (
              <>
                <Truck size={12} /> {deliveryEstimate(quote.zone)}
                {quote.zone.free_above_paise && quote.shipping_paise > 0
                  ? ` · Free delivery on orders above ${formatPaise(quote.zone.free_above_paise)}`
                  : ""}
              </>
            ) : quote.free_shipping_above_paise && quote.shipping_paise > 0 ? (
              `Free shipping on orders above ${formatPaise(quote.free_shipping_above_paise)}. Prices include all taxes.`
            ) : (
              "Prices include all taxes."
            )}
          </p>

          <form onSubmit={handlePlaceOrder}>
            <button type="submit" className="jp-place-order-btn" disabled={!canPlaceOrder}>
              {placing ? <LoaderCircle size={15} className="jp-location-spinner" /> : <LockKeyhole size={15} />}
              {placing
                ? "Placing Order..."
                : paymentMethod === "online"
                  ? `Pay ${formatPaise(quote.total_paise)}`
                  : "Place Order"}
            </button>
          </form>

          {blockedReason && !message.text && (
            <div className="jp-checkout-message error" role="status">
              {blockedReason}
            </div>
          )}

          {message.text && (
            <div className={`jp-checkout-message ${message.type}`} role="status">
              {message.text}
            </div>
          )}

          <div className="jp-checkout-security">
            <ShieldCheck size={17} />
            <span>Your information is securely protected.</span>
          </div>

          <div className="jp-checkout-trust">
            <PackageCheck size={15} />
            <span>Quality assured products</span>
          </div>
        </aside>
      </div>
    </div>
  );
}
