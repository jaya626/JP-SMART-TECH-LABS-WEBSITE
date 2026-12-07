// "Use live location" for the address form.
// 1. Reads the device position (the browser asks the user for permission).
// 2. Turns it into a postal address with OpenStreetMap's Nominatim service.

const REVERSE_GEOCODE_URL = "https://nominatim.openstreetmap.org/reverse";

const POSITION_ERRORS = {
  1: "Location permission was denied. Allow location access for this site in your browser settings and try again.",
  2: "Your location could not be determined. Check that location services are on and try again.",
  3: "Finding your location took too long. Please try again.",
};

export const isLiveLocationSupported = () =>
  typeof navigator !== "undefined" && "geolocation" in navigator;

export const getCurrentPosition = () =>
  new Promise((resolve, reject) => {
    if (!isLiveLocationSupported()) {
      reject(new Error("Your browser does not support location access."));
      return;
    }

    if (!window.isSecureContext) {
      reject(new Error("Live location needs a secure (https) connection."));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({
          latitude: Number(position.coords.latitude.toFixed(6)),
          longitude: Number(position.coords.longitude.toFixed(6)),
          accuracy: Math.round(position.coords.accuracy),
        }),
      (error) =>
        reject(new Error(POSITION_ERRORS[error.code] || "Unable to get your location.")),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    );
  });

const firstOf = (...values) => values.find((value) => value && String(value).trim()) || "";

// Returns address-form fields. Any field may be empty if the map data has no value.
export const reverseGeocode = async ({ latitude, longitude }) => {
  const params = new URLSearchParams({
    format: "jsonv2",
    lat: String(latitude),
    lon: String(longitude),
    addressdetails: "1",
    zoom: "18",
    "accept-language": "en",
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch(`${REVERSE_GEOCODE_URL}?${params}`, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });

    if (!response.ok) throw new Error(`Lookup failed (${response.status})`);

    const data = await response.json();
    const a = data?.address || {};

    const street = [a.house_number, firstOf(a.road, a.pedestrian, a.street)]
      .filter(Boolean)
      .join(", ");

    const area = firstOf(a.neighbourhood, a.suburb, a.quarter, a.residential, a.hamlet);

    const postcode = String(a.postcode || "").replace(/\s/g, "");

    return {
      addressLine1: firstOf(street, area, a.building, a.amenity),
      addressLine2: street ? area : "",
      landmark: street ? firstOf(a.amenity, a.building, a.shop) : "",
      city: firstOf(a.city, a.town, a.village, a.municipality, a.city_district, a.county, a.state_district),
      state: a.state || "",
      postalCode: /^[1-9][0-9]{5}$/.test(postcode) ? postcode : "",
    };
  } finally {
    clearTimeout(timer);
  }
};

export const getMapLink = ({ latitude, longitude }) =>
  `https://www.google.com/maps?q=${latitude},${longitude}`;
