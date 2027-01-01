import { useCallback, useEffect, useRef, useState } from "react";
import { ImagePlus, Images, Loader2, Maximize, Minimize, Move, Pencil, Megaphone, Trash2, X, Eye, EyeOff } from "lucide-react";

import { getBanners, createBanner, updateBanner, deleteBanner } from "../../services/sellerService";
import { getApiErrorMessage } from "../../services/api";
import {
  CENTERED,
  MAX_ZOOM,
  exportBannerImage,
  isBannerShape,
  wholeZoom,
  zoomView,
} from "../../utils/bannerImage";
import BannerImageFrame from "./BannerImageFrame";
import OfferPreview, { toOfferCoupon } from "./OfferPreview";
import { SellerNotice } from "./SellerState";
import "../../styles/seller/seller-banners.css";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

// Reads a picture's size. Pictures already on the site are loaded so that the
// browser lets us save an adjusted copy ("?adjust" skips the copy it cached).
const loadPicture = (address) =>
  new Promise((resolve, reject) => {
    const local = address.startsWith("blob:");
    const src = local ? address : `${address}?adjust=1`;
    const element = new Image();
    if (!local) element.crossOrigin = "anonymous";
    element.onload = () =>
      resolve({ src, element, ratio: element.naturalWidth / element.naturalHeight });
    element.onerror = () => reject(new Error("This picture could not be opened. Please choose another one."));
    element.src = src;
  });

const emptyForm = {
  title: "",
  subtitle: "",
  buttonLabel: "",
  linkUrl: "/shop",
  couponId: "",
  sortOrder: "0",
  isActive: true,
  startsAt: "",
  endsAt: "",
};

const toLocalInput = (value) => {
  if (!value) return "";
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
};

const toIso = (value) => (value ? new Date(value).toISOString() : "");

const isLiveNow = (banner) => {
  const now = Date.now();
  return banner.isActive
    && (!banner.startsAt || new Date(banner.startsAt).getTime() <= now)
    && (!banner.endsAt || new Date(banner.endsAt).getTime() > now);
};

// Home page offer slides, managed on the Coupons page.
// coupons: the seller's coupons ({ id, code, ... }) to show a code on a slide.
// onAnnounce: tells the customers about one live offer.
// onBanners: receives the loaded banners, for the coupon form's preview.
function PromoBannerManager({ coupons = [], onBanners, onAnnounce }) {
  const [banners, setBanners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState(null);
  const [editing, setEditing] = useState(null); // null | "new" | banner
  const [form, setForm] = useState(emptyForm);
  const [picture, setPicture] = useState(null); // { src, element, ratio }
  const [pictureError, setPictureError] = useState("");
  const [view, setView] = useState(CENTERED);
  // True when the picture is new or was moved, so it must be uploaded.
  const [pictureChanged, setPictureChanged] = useState(false);
  // Only the last picture asked for may appear.
  const pictureRequest = useRef(0);
  const [imageNote, setImageNote] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState("");

  const closeNotice = useCallback(() => setNotice(null), []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const list = await getBanners();
      setBanners(list);
      onBanners?.(list);
    } catch (error) {
      setLoadError(getApiErrorMessage(error, "Unable to load the offer banners."));
    } finally {
      setLoading(false);
    }
  }, [onBanners]);

  useEffect(() => {
    load();
  }, [load]);

  // Free the chosen file's address when another picture takes its place.
  useEffect(() => {
    const src = picture?.src;
    return () => {
      if (src?.startsWith("blob:")) URL.revokeObjectURL(src);
    };
  }, [picture?.src]);

  const clearPicture = () => {
    pictureRequest.current += 1;
    setPicture(null);
    setPictureError("");
    setPictureChanged(false);
    setView(CENTERED);
    setImageNote("");
  };

  const moveView = (change) => {
    setView(change);
    setPictureChanged(true);
  };

  const openForm = (banner) => {
    setFormError("");
    clearPicture();
    if (banner) {
      setEditing(banner);
      setForm({
        title: banner.title,
        subtitle: banner.subtitle,
        buttonLabel: banner.buttonLabel,
        linkUrl: banner.linkUrl,
        couponId: banner.couponId || "",
        sortOrder: String(banner.sortOrder ?? 0),
        isActive: banner.isActive,
        startsAt: toLocalInput(banner.startsAt),
        endsAt: toLocalInput(banner.endsAt),
      });
      if (banner.imageUrl) {
        const request = pictureRequest.current;
        loadPicture(banner.imageUrl)
          .then((loaded) => {
            if (request !== pictureRequest.current) return;
            setPicture(loaded);
            // As it looks on the home page now.
            setView({ ...CENTERED, zoom: isBannerShape(loaded.ratio) ? 1 : wholeZoom(loaded.ratio) });
          })
          .catch((error) => {
            if (request === pictureRequest.current) setPictureError(error.message);
          });
      }
    } else {
      setEditing("new");
      setForm(emptyForm);
    }
  };

  const closeForm = () => {
    if (saving) return;
    setEditing(null);
    clearPicture();
  };

  const pickImage = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type)) {
      setFormError("Choose a JPG, PNG or WebP image.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setFormError("The image must be 5 MB or smaller.");
      return;
    }
    setFormError("");

    const url = URL.createObjectURL(file);
    pictureRequest.current += 1;
    const request = pictureRequest.current;
    try {
      const loaded = await loadPicture(url);
      if (request !== pictureRequest.current) {
        URL.revokeObjectURL(url);
        return;
      }
      setPicture(loaded);
      setPictureError("");
      setView(CENTERED);
      setPictureChanged(true);
      setImageNote(
        loaded.element.naturalWidth < 800
          ? "This picture is small and may look blurry. Use one at least 1600 px wide."
          : "",
      );
    } catch (error) {
      URL.revokeObjectURL(url);
      setFormError(error.message);
    }
  };

  const update = (field) => (event) => {
    const value = event.target.type === "checkbox" ? event.target.checked : event.target.value;
    setForm((current) => ({ ...current, [field]: value }));
  };

  const save = async (event) => {
    event.preventDefault();
    if (editing === "new" && !picture) {
      setFormError("Choose a banner picture first.");
      return;
    }
    const link = form.linkUrl.trim();
    if (link && !/^(\/(?!\/)|https:\/\/)/.test(link)) {
      setFormError("The link must be a page on this site (like /shop) or start with https://");
      return;
    }
    if (form.startsAt && form.endsAt && new Date(form.endsAt) <= new Date(form.startsAt)) {
      setFormError("The end date must be after the start date.");
      return;
    }

    const payload = {
      title: form.title.trim(),
      subtitle: form.subtitle.trim(),
      buttonLabel: form.buttonLabel.trim(),
      linkUrl: link,
      couponId: form.couponId,
      sortOrder: form.sortOrder || "0",
      isActive: form.isActive ? "true" : "false",
      startsAt: toIso(form.startsAt),
      endsAt: toIso(form.endsAt),
    };

    setSaving(true);
    setFormError("");
    try {
      const image = picture && pictureChanged ? await exportBannerImage(picture.element, view) : null;
      if (editing === "new") await createBanner(payload, image);
      else await updateBanner(editing.id, payload, image);
      setNotice({ type: "success", text: editing === "new" ? "Offer banner added to the home page." : "Offer banner updated." });
      setEditing(null);
      clearPicture();
      await load();
    } catch (error) {
      setFormError(getApiErrorMessage(error, "Unable to save the banner."));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (banner) => {
    setBusyId(banner.id);
    try {
      await updateBanner(banner.id, { isActive: banner.isActive ? "false" : "true" });
      await load();
    } catch (error) {
      setNotice({ type: "error", text: getApiErrorMessage(error, "Unable to update the banner.") });
    } finally {
      setBusyId("");
    }
  };

  const remove = async (banner) => {
    if (!window.confirm(`Delete the offer banner${banner.title ? ` "${banner.title}"` : ""}? This cannot be undone.`)) return;
    setBusyId(banner.id);
    try {
      await deleteBanner(banner.id);
      setNotice({ type: "success", text: "Offer banner deleted." });
      await load();
    } catch (error) {
      setNotice({ type: "error", text: getApiErrorMessage(error, "Unable to delete the banner.") });
    } finally {
      setBusyId("");
    }
  };

  // The offer as typed so far, in the shape the home page gets.
  const chosenCoupon = coupons.find((coupon) => coupon.id === form.couponId);
  const couponShows = chosenCoupon?.currentStatus === "Active";
  const draft = {
    title: form.title.trim(),
    subtitle: form.subtitle.trim(),
    buttonLabel: form.buttonLabel.trim(),
    linkUrl: form.linkUrl.trim(),
    coupon: couponShows ? toOfferCoupon(chosenCoupon) : null,
  };
  const draftIsLive = isLiveNow({ isActive: form.isActive, startsAt: form.startsAt, endsAt: form.endsAt });
  const frame = (label) =>
    picture && <BannerImageFrame picture={picture} view={view} onMove={moveView} label={label} />;

  const couponCode = (id) => coupons.find((coupon) => coupon.id === id)?.code;

  return (
    <section className="banner-manager" aria-labelledby="banner-manager-title">
      <SellerNotice notice={notice} onClose={closeNotice} />

      <div className="banner-manager-head">
        <div>
          <h2 id="banner-manager-title"><Images size={20} /> Home page offers</h2>
          <p>
            Offer slides shown on the home page between the categories and the
            customization studio. Link a coupon to show its code on the slide.
          </p>
        </div>
        <button type="button" className="banner-add-btn" onClick={() => openForm(null)}>
          <ImagePlus size={17} /> Add offer banner
        </button>
      </div>

      {loading && <p className="banner-muted"><Loader2 size={16} className="banner-spin" /> Loading banners...</p>}
      {!loading && loadError && (
        <p className="banner-error" role="alert">
          {loadError}{" "}
          <button type="button" onClick={load}>Try again</button>
        </p>
      )}
      {!loading && !loadError && banners.length === 0 && (
        <p className="banner-muted">No offer banners yet. Add one to show it on the home page.</p>
      )}

      {!loading && banners.length > 0 && (
        <div className="banner-grid">
          {banners.map((banner) => (
            <article key={banner.id} className={`banner-card ${isLiveNow(banner) ? "" : "is-off"}`}>
              <div className="banner-thumb">
                {banner.imageUrl && <img src={banner.imageUrl} alt="" loading="lazy" />}
                <span className={`banner-state ${isLiveNow(banner) ? "live" : ""}`}>
                  {isLiveNow(banner) ? "Live" : banner.isActive ? "Scheduled / ended" : "Hidden"}
                </span>
              </div>
              <div className="banner-info">
                <strong>{banner.title || "Untitled offer"}</strong>
                {banner.subtitle && <span>{banner.subtitle}</span>}
                <small>
                  Order {banner.sortOrder}
                  {banner.couponId && ` · Coupon ${couponCode(banner.couponId) || "linked"}`}
                  {banner.linkUrl && ` · ${banner.linkUrl}`}
                </small>
              </div>
              <div className="banner-actions">
                <button type="button" onClick={() => toggleActive(banner)} disabled={busyId === banner.id} title={banner.isActive ? "Hide from home page" : "Show on home page"}>
                  {banner.isActive ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
                <button
                  type="button"
                  onClick={() => onAnnounce(banner)}
                  disabled={!isLiveNow(banner)}
                  title={isLiveNow(banner) ? "Announce to customers" : "Only a live offer can be announced"}
                >
                  <Megaphone size={16} />
                </button>
                <button type="button" onClick={() => openForm(banner)} title="Edit">
                  <Pencil size={16} />
                </button>
                <button type="button" className="danger" onClick={() => remove(banner)} disabled={busyId === banner.id} title="Delete">
                  <Trash2 size={16} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {editing && (
        <div className="banner-modal-overlay" onClick={closeForm}>
          <form className="banner-modal" onSubmit={save} onClick={(event) => event.stopPropagation()}>
            <div className="banner-modal-head">
              <h3>{editing === "new" ? "Add offer banner" : "Edit offer banner"}</h3>
              <button type="button" onClick={closeForm} aria-label="Close"><X size={19} /></button>
            </div>

            {picture ? (
              <div className="banner-adjust">
                <div className="banner-adjust-frame">
                  {frame("Banner picture. Drag it or use the arrow keys to choose the part that shows.")}
                </div>
                <div className="banner-adjust-side">
                  <p><Move size={15} /> Drag the picture to choose the part that shows.</p>
                  <label>
                    Zoom
                    <input
                      type="range"
                      min={wholeZoom(picture.ratio)}
                      max={MAX_ZOOM}
                      step="0.01"
                      value={view.zoom}
                      onChange={(event) => moveView((current) => zoomView(picture.ratio, current, Number(event.target.value)))}
                    />
                  </label>
                  <div className="banner-adjust-buttons">
                    <button type="button" onClick={() => moveView(CENTERED)}>
                      <Maximize size={14} /> Fill frame
                    </button>
                    <button type="button" onClick={() => moveView({ ...CENTERED, zoom: wholeZoom(picture.ratio) })}>
                      <Minimize size={14} /> Show whole picture
                    </button>
                    <label className="banner-replace">
                      <ImagePlus size={14} /> Change picture
                      <input type="file" accept="image/jpeg,image/png,image/webp" onChange={pickImage} />
                    </label>
                  </div>
                </div>
              </div>
            ) : (
              <label className="banner-drop">
                <span>
                  <ImagePlus size={26} />
                  {editing !== "new" && !pictureError ? "Loading the picture..." : pictureError || "Choose a picture (JPG, PNG or WebP, up to 5 MB). You can adjust it next."}
                </span>
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={pickImage} />
              </label>
            )}
            {imageNote && <p className="banner-image-note">{imageNote}</p>}
            <p className="banner-public-note">
              Banners are public on the home page. Use promotional artwork only, never documents or personal details.
            </p>

            <div className="banner-fields">
              <label>Title<input value={form.title} onChange={update("title")} maxLength={120} placeholder="Festive sale" /></label>
              <label>Subtitle<input value={form.subtitle} onChange={update("subtitle")} maxLength={240} placeholder="Up to 20% off on 3D printed products" /></label>
              <label>
                Coupon to show
                <select value={form.couponId} onChange={update("couponId")}>
                  <option value="">No coupon</option>
                  {coupons.map((coupon) => (
                    <option key={coupon.id} value={coupon.id}>{coupon.code}</option>
                  ))}
                </select>
              </label>
              <label>Button text<input value={form.buttonLabel} onChange={update("buttonLabel")} maxLength={40} placeholder="Shop now" /></label>
              <label>Button link<input value={form.linkUrl} onChange={update("linkUrl")} maxLength={300} placeholder="/shop" /></label>
              <label>Order (lower shows first)<input type="number" min="0" max="999" value={form.sortOrder} onChange={update("sortOrder")} /></label>
              <label>Show from (optional)<input type="datetime-local" value={form.startsAt} onChange={update("startsAt")} /></label>
              <label>Show until (optional)<input type="datetime-local" value={form.endsAt} onChange={update("endsAt")} /></label>
            </div>

            <label className="banner-check">
              <input type="checkbox" checked={form.isActive} onChange={update("isActive")} />
              Show on the home page
            </label>

            <OfferPreview
              banner={draft}
              media={frame("Banner picture in the preview. Drag it or use the arrow keys to move it.")
                || <div className="offer-preview-empty">Your banner picture</div>}
            >
              {chosenCoupon && !couponShows && (
                <p className="banner-image-note">
                  Coupon {chosenCoupon.code} is {chosenCoupon.currentStatus.toLowerCase()}, so its code is not shown to shoppers now.
                </p>
              )}
              {!draftIsLive && (
                <p className="banner-image-note">
                  {form.isActive ? "With these dates, this offer is not on the home page right now." : "This offer is hidden from the home page."}
                </p>
              )}
            </OfferPreview>

            {formError && <p className="banner-error" role="alert">{formError}</p>}

            <div className="banner-modal-actions">
              <button type="button" onClick={closeForm} disabled={saving}>Cancel</button>
              <button type="submit" className="primary" disabled={saving}>
                {saving && <Loader2 size={15} className="banner-spin" />}
                {editing === "new" ? "Add banner" : "Save changes"}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}

export default PromoBannerManager;
