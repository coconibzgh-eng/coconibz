import "./supabase-client.js";
import { invokeEdgeFunction } from "./edge-function-client.js";

const WHATSAPP_NUMBER = "233246344188";
const shopSelect = document.querySelector("#shop-select");
const pickupShopField = document.querySelector("#pickup-shop-field");
const locationGrid = document.querySelector(".location-grid");
const locationsSubtitle = document.querySelector("#locations-subtitle");
const shopLoadStatus = document.querySelector("#shop-load-status");
const deliveryDetails = document.querySelector("#delivery-details");
const deliveryArea = document.querySelector("#delivery-area");
const deliveryLocation = document.querySelector("#delivery-location");
const useLocationButton = document.querySelector("#use-location");
const locationStatus = document.querySelector("#location-status");
const orderSummary = document.querySelector("#order-summary");
const orderSelected = document.querySelector("#order-selected");
const orderAccountStatus = document.querySelector("#order-account-status");
const orderBillItems = document.querySelector("#order-bill-items");
const orderSubtotal = document.querySelector("#order-subtotal");
const orderDeliveryFee = document.querySelector("#order-delivery-fee");
const orderTotal = document.querySelector("#order-total");
const orderBillNote = document.querySelector("#order-bill-note");
const menuToggle = document.querySelector(".menu-toggle");
const navMenu = document.querySelector("#primary-menu");
const siteHeader = document.querySelector(".site-header");
const backend = window.coconibzBackend;
const PENDING_ORDER_KEY = "coconibz-pending-order";
let currentSession = null;
let orderSubmissionInProgress = false;
let pendingWhatsAppUrl = null;

function formatGhs(amount) {
  return `GHS ${amount}`;
}

function makeWhatsAppUrl(message, number = WHATSAPP_NUMBER) {
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

function getSelectedItems() {
  return [...document.querySelectorAll(".product-card[data-order-product]")]
    .map((card) => ({
      flavor: card.dataset.orderProduct,
      productKey: card.dataset.productKey,
      quantity: Number(card.querySelector("[data-flavor-quantity]").value),
      unitPrice: Number(card.dataset.price),
    }))
    .filter((item) => item.quantity > 0);
}

function savePendingOrder() {
  const items = getSelectedItems().map(({ productKey, quantity }) => ({ productKey, quantity }));
  const fulfillment = document.querySelector('input[name="fulfillment"]:checked').value;
  sessionStorage.setItem(PENDING_ORDER_KEY, JSON.stringify({
    items,
    fulfillment,
    shopId: shopSelect.selectedOptions[0]?.dataset.shopId || null,
    deliveryArea: deliveryArea.value || null,
    deliveryAddress: deliveryLocation.value.trim(),
  }));
}

function restorePendingOrder() {
  const serializedOrder = sessionStorage.getItem(PENDING_ORDER_KEY);
  if (!serializedOrder) {
    return;
  }

  try {
    const order = JSON.parse(serializedOrder);
    if (!Array.isArray(order.items)) {
      throw new Error("Saved order is invalid.");
    }
    order.items.forEach(({ productKey, quantity }) => {
      const card = document.querySelector(`.product-card[data-product-key="${productKey}"]`);
      const output = card?.querySelector("[data-flavor-quantity]");
      if (output && Number.isInteger(quantity) && quantity >= 0 && quantity <= 20) {
        output.value = String(quantity);
        output.textContent = String(quantity);
      }
    });
    if (order.fulfillment === "delivery" || order.fulfillment === "pickup") {
      document.querySelector(`input[name="fulfillment"][value="${order.fulfillment}"]`).checked = true;
    }
    if (order.shopId) {
      shopSelect.value = [...shopSelect.options].find((option) => option.dataset.shopId === order.shopId)?.value || "Any shop";
    }
    if (typeof order.deliveryArea === "string") {
      deliveryArea.value = order.deliveryArea;
    }
    if (typeof order.deliveryAddress === "string") {
      deliveryLocation.value = order.deliveryAddress;
    }
  } catch (error) {
    sessionStorage.removeItem(PENDING_ORDER_KEY);
    orderAccountStatus.textContent = `Could not restore your saved order: ${error.message}`;
  }
}

function updateOrderAccountStatus() {
  if (!backend?.configured) {
    orderAccountStatus.textContent = "Order tracking is not connected yet. Complete the Supabase setup to save and track orders.";
    return;
  }
  orderAccountStatus.textContent = currentSession
    ? "Signed in. Your order will be saved to My Orders before WhatsApp opens."
    : "Sign in or join to save and track your order.";
}

function updateWhatsAppLinks() {
  document.querySelectorAll('[data-whatsapp="general"]').forEach((link) => {
    link.href = makeWhatsAppUrl("Hello COCONIBZ, I would like to know more about your coconut drinks. Please share the details.");
  });
}

function updateCombinedOrder() {
  const selectedItems = getSelectedItems();
  savePendingOrder();

  const totalQuantity = selectedItems.reduce((total, item) => total + item.quantity, 0);
  const subtotal = selectedItems.reduce((total, item) => total + item.quantity * item.unitPrice, 0);
  const fulfillment = document.querySelector('input[name="fulfillment"]:checked').value;
  const isDelivery = fulfillment === "delivery";
  const pickupNumber = shopSelect.selectedOptions[0]?.dataset.whatsapp || WHATSAPP_NUMBER;
  const pickupReady = isDelivery || Boolean(shopSelect.selectedOptions[0]?.dataset.shopId);
  const selectedArea = deliveryArea.selectedOptions[0];
  const deliveryFee = Number(selectedArea?.dataset.fee || 0);
  const deliveryAddress = deliveryLocation.value.trim();
  const deliveryReady = !isDelivery || Boolean(deliveryArea.value && deliveryAddress);
  const hasItems = selectedItems.length > 0 && deliveryReady && pickupReady;

  orderBillItems.replaceChildren();
  if (!selectedItems.length) {
    const emptyItem = document.createElement("li");
    emptyItem.className = "order-bill-empty";
    emptyItem.textContent = "Choose quantities to preview your bill.";
    orderBillItems.append(emptyItem);
  } else {
    selectedItems.forEach((item) => {
      const row = document.createElement("li");
      const description = document.createElement("span");
      const amount = document.createElement("strong");
      description.textContent = `${item.flavor} × ${item.quantity}`;
      amount.textContent = formatGhs(item.quantity * item.unitPrice);
      row.append(description, amount);
      orderBillItems.append(row);
    });
  }

  orderSubtotal.textContent = formatGhs(subtotal);
  orderDeliveryFee.textContent = isDelivery && !deliveryArea.value ? "Choose area" : formatGhs(isDelivery ? deliveryFee : 0);
  orderTotal.textContent = isDelivery && !deliveryArea.value
    ? "Choose area"
    : formatGhs(subtotal + (isDelivery ? deliveryFee : 0));
  orderBillNote.textContent = !selectedItems.length
    ? "Choose quantities to preview your bill."
    : isDelivery && !deliveryArea.value
      ? "Choose a delivery area to see the delivery fee and total."
      : isDelivery && !deliveryAddress
        ? "Add your delivery location before placing your order."
        : isDelivery
          ? "Delivery fee is included for your selected area."
          : "Pickup selected. No delivery fee.";

  if (!selectedItems.length) {
    orderSummary.textContent = "Choose a quantity for each flavor you want.";
  } else if (!pickupReady) {
    orderSummary.textContent = "Choose a pickup shop so your order is sent to the right location.";
  } else if (!deliveryReady) {
    orderSummary.textContent = "Choose a delivery area and enter your delivery location.";
  } else {
    const selection = `${selectedItems.length} flavor${selectedItems.length === 1 ? "" : "s"} · ${totalQuantity} bottle${totalQuantity === 1 ? "" : "s"} selected.`;
    orderSummary.textContent = fulfillment === "delivery" ? `${selection} Delivery fee: GHS ${deliveryFee}.` : selection;
  }

  orderSelected.setAttribute("aria-disabled", String(!hasItems));
  orderSelected.tabIndex = hasItems ? 0 : -1;
  orderSelected.classList.toggle("is-disabled", !hasItems);
  orderSelected.classList.toggle("is-submitting", orderSubmissionInProgress);
  orderSelected.setAttribute("aria-busy", String(orderSubmissionInProgress));

  if (!hasItems) {
    orderSelected.href = "#";
    return;
  }

  const itemLines = selectedItems
    .map((item) => `- ${item.flavor} x ${item.quantity} @ ${formatGhs(item.unitPrice)} each = ${formatGhs(item.quantity * item.unitPrice)}`)
    .join("\n");
  const serviceLines = isDelivery
    ? `Service: Delivery.\nArea: ${deliveryArea.value}.\nDelivery location: ${deliveryAddress}.\nDelivery fee: ${formatGhs(deliveryFee)}.\nTotal: ${formatGhs(subtotal + deliveryFee)}.`
    : `Service: Pickup.\nPickup shop: ${shopSelect.value}.`;
  const message = `Hello COCONIBZ, I would like to order:\n${itemLines}\nSubtotal: ${formatGhs(subtotal)}.\n${serviceLines}${isDelivery ? "" : `\nTotal: ${formatGhs(subtotal)}.`}\nPlease confirm availability.`;
  orderSelected.href = makeWhatsAppUrl(message, isDelivery ? WHATSAPP_NUMBER : pickupNumber);
}

function updateFulfillmentFields() {
  const isDelivery = document.querySelector('input[name="fulfillment"]:checked').value === "delivery";
  pickupShopField.hidden = isDelivery;
  deliveryDetails.hidden = !isDelivery;
  updateCombinedOrder();
}

orderSelected.addEventListener("click", async (event) => {
  event.preventDefault();
  if (pendingWhatsAppUrl) {
    window.location.assign(pendingWhatsAppUrl);
    return;
  }
  if (orderSelected.getAttribute("aria-disabled") === "true") {
    return;
  }
  if (orderSubmissionInProgress) return;
  if (!backend?.configured) {
    orderSummary.textContent = "Order tracking is not set up yet. Please contact COCONIBZ on WhatsApp while the account system is configured.";
    return;
  }
  if (!currentSession) {
    savePendingOrder();
    window.location.href = `account.html?next=${encodeURIComponent("index.html?resumeOrder=1#flavors")}`;
    return;
  }

  orderSubmissionInProgress = true;
  orderSelected.setAttribute("aria-disabled", "true");
  orderSelected.tabIndex = -1;
  orderSummary.textContent = "Saving your order securely...";
  const items = getSelectedItems();
  const fulfillment = document.querySelector('input[name="fulfillment"]:checked').value;
  const isDelivery = fulfillment === "delivery";
  const deliveryFee = Number(deliveryArea.selectedOptions[0]?.dataset.fee || 0);
  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const shopId = isDelivery ? null : shopSelect.selectedOptions[0]?.dataset.shopId || null;
  const pickupNumber = shopSelect.selectedOptions[0]?.dataset.whatsapp || WHATSAPP_NUMBER;
  const itemLines = items
    .map((item) => `- ${item.flavor} x ${item.quantity} @ ${formatGhs(item.unitPrice)} each = ${formatGhs(item.quantity * item.unitPrice)}`)
    .join("\n");
  const serviceLines = isDelivery
    ? `Service: Delivery.\nArea: ${deliveryArea.value}.\nDelivery location: ${deliveryLocation.value.trim()}.\nDelivery fee: ${formatGhs(deliveryFee)}.\nTotal: ${formatGhs(subtotal + deliveryFee)}.`
    : `Service: Pickup.\nPickup shop: ${shopSelect.value}.\nTotal: ${formatGhs(subtotal)}.`;
  const message = `Hello COCONIBZ, I would like to order:\n${itemLines}\nSubtotal: ${formatGhs(subtotal)}.\n${serviceLines}\nPlease confirm availability.`;

  try {
    const { data: orderId, error } = await backend.client.rpc("place_coconibz_order", {
      p_shop_id: shopId,
      p_fulfillment: fulfillment,
      p_delivery_area: isDelivery ? deliveryArea.value : null,
      p_delivery_address: isDelivery ? deliveryLocation.value.trim() : null,
      p_items: items.map(({ productKey, quantity }) => ({ product_key: productKey, quantity })),
    });
    if (error) throw error;
    sessionStorage.removeItem(PENDING_ORDER_KEY);
    const whatsappUrl = makeWhatsAppUrl(message, isDelivery ? WHATSAPP_NUMBER : pickupNumber);
    let smsError = null;
    try {
      await invokeEdgeFunction(backend.client, "coconibz-notify-sms", {
        kind: "order_confirmation",
        order_id: orderId,
      });
    } catch (error) {
      smsError = error;
    }
    if (smsError) {
      pendingWhatsAppUrl = whatsappUrl;
      orderSubmissionInProgress = false;
      orderSelected.removeAttribute("aria-disabled");
      orderSelected.removeAttribute("aria-busy");
      orderSelected.tabIndex = 0;
      orderSelected.textContent = "Continue to WhatsApp";
      orderSummary.textContent = `Your order was saved, but its confirmation SMS could not be sent (${smsError.message}). Continue to WhatsApp to complete your request.`;
      return;
    }
    window.location.assign(whatsappUrl);
  } catch (error) {
    orderSubmissionInProgress = false;
    updateCombinedOrder();
    orderSummary.textContent = `Could not save your order, so WhatsApp was not opened. ${error.message}`;
  }
});

document.querySelectorAll("[data-mix-change]").forEach((button) => {
  button.addEventListener("click", () => {
    const card = button.closest(".product-card");
    const quantityOutput = card.querySelector("[data-flavor-quantity]");
    const nextQuantity = Math.max(0, Math.min(20, Number(quantityOutput.value) + Number(button.dataset.mixChange)));
    quantityOutput.value = String(nextQuantity);
    quantityOutput.textContent = String(nextQuantity);
    updateCombinedOrder();
  });
});
shopSelect.addEventListener("change", updateCombinedOrder);
document.querySelectorAll('input[name="fulfillment"]').forEach((input) => {
  input.addEventListener("change", updateFulfillmentFields);
});
deliveryArea.addEventListener("change", updateCombinedOrder);
deliveryLocation.addEventListener("input", updateCombinedOrder);

useLocationButton.addEventListener("click", () => {
  if (!navigator.geolocation) {
    locationStatus.textContent = "Location is unavailable here. Enter your address or a nearby landmark.";
    return;
  }

  useLocationButton.disabled = true;
  locationStatus.textContent = "Getting your location...";
  navigator.geolocation.getCurrentPosition((position) => {
    deliveryLocation.value = `${position.coords.latitude.toFixed(6)}, ${position.coords.longitude.toFixed(6)}`;
    locationStatus.textContent = "Location added. Add a nearby landmark if helpful.";
    useLocationButton.disabled = false;
    updateCombinedOrder();
  }, () => {
    locationStatus.textContent = "Could not get your location. Enter your address or a nearby landmark.";
    useLocationButton.disabled = false;
  }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
});
function registerLocationCard(card) {
  const shopName = card.querySelector("h3").textContent.trim();
  const address = card.querySelector("[data-shop-address]").dataset.shopAddress.trim();
  const shopValue = address ? `${shopName} - ${address}` : shopName;
  const option = document.createElement("option");
  option.value = shopValue;
  option.textContent = shopName;
  option.dataset.shopId = card.dataset.shopId;
  const shopWhatsAppNumber = card.querySelector(".shop-whatsapp")?.href.match(/wa\.me\/(\d+)/)?.[1];
  if (shopWhatsAppNumber) {
    option.dataset.whatsapp = shopWhatsAppNumber;
  }
  shopSelect.append(option);

  const directionsLink = card.querySelector(".directions-link");
  const mapQuery = address ? `${shopName}, ${address}` : shopName;
  directionsLink.href = card.dataset.mapUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`;
}

function addPublicShopCard(shop, index) {
  const card = document.createElement("article");
  card.className = "location-card reveal is-visible";
  card.dataset.shopId = shop.id;
  if (shop.map_url) card.dataset.mapUrl = shop.map_url;

  const locationIndex = document.createElement("span");
  locationIndex.className = "location-index";
  locationIndex.textContent = String(index).padStart(2, "0");

  const details = document.createElement("div");
  const name = document.createElement("h3");
  name.textContent = shop.name;
  const address = document.createElement("p");
  address.dataset.shopAddress = shop.address || "";
  address.textContent = shop.address || "Address/GPS pin to be added";
  details.append(name, address);

  const whatsappNumber = String(shop.whatsapp_number || "").replace(/\D/g, "");
  if (whatsappNumber) {
    const whatsapp = document.createElement("a");
    whatsapp.className = "shop-whatsapp";
    whatsapp.href = makeWhatsAppUrl(
      `Hello, I would like to order from COCONIBZ at ${shop.name}. Please share the details.`,
      whatsappNumber
    );
    whatsapp.target = "_blank";
    whatsapp.rel = "noopener noreferrer";
    whatsapp.textContent = `WhatsApp: +${whatsappNumber}`;
    details.append(whatsapp);
  }

  const hours = document.createElement("span");
  hours.className = "opening-hours";
  hours.textContent = shop.opening_hours || "Hours to be confirmed";
  details.append(hours);

  const directions = document.createElement("a");
  directions.className = "directions-link";
  directions.target = "_blank";
  directions.rel = "noopener noreferrer";
  directions.setAttribute("aria-label", `Get directions to ${shop.name}`);
  directions.textContent = "↗";
  card.append(locationIndex, details, directions);
  locationGrid.append(card);
  registerLocationCard(card);
}

async function initializePublicPickupOptions() {
  if (backend?.configured) {
    const { data, error } = await backend.client
      .from("shops")
      .select("id,name,whatsapp_number,address,map_url,opening_hours")
      .order("name");
    if (error) {
      shopLoadStatus.textContent = `Could not load the current pickup list; showing saved location details. ${error.message}`;
    } else if (!Array.isArray(data) || data.length === 0) {
      shopLoadStatus.textContent = "No shops were returned by the database; showing saved location details.";
    } else {
      locationGrid.replaceChildren();
      [...shopSelect.options].slice(1).forEach((option) => option.remove());
      data.forEach((shop, index) => {
        addPublicShopCard(shop, index + 1);
      });
    }
  }
  const shopCount = locationGrid.querySelectorAll(".location-card").length;
  locationsSubtitle.textContent = `${shopCount} ${shopCount === 1 ? "spot" : "spots"} to find your new favorite sip.`;
  restorePendingOrder();
  updateWhatsAppLinks();
  updateFulfillmentFields();
  updateCombinedOrder();
}

function initializeHomepageMarketing() {
  const promotionGrid = document.querySelector("#promotion-grid");
  const promotionStatus = document.querySelector("#promotion-status");
  const galleryImage = document.querySelector("#gallery-image");
  const galleryVideo = document.querySelector("#gallery-video");
  const galleryVideoSource = document.querySelector("#gallery-video-source");
  const galleryCaption = document.querySelector("#gallery-caption");
  const galleryStatus = document.querySelector("#gallery-status");
  const galleryPauseButton = document.querySelector("#gallery-pause");
  const galleryNextButton = document.querySelector("#gallery-next");
  let galleryItems = [];
  let galleryIndex = -1;
  let galleryPaused = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let galleryTimer = null;

  function marketingImageUrl(path) {
    return backend.client.storage.from("site-marketing").getPublicUrl(path).data.publicUrl;
  }

  function safePromotionHref(target) {
    if (!target) return null;
    if (target.startsWith("#")) return target;
    if (target.startsWith("/") && !target.startsWith("//")) return target;
    try {
      const url = new URL(target);
      return url.protocol === "https:" ? url.href : null;
    } catch {
      return null;
    }
  }

  function getVideoMimeType(path) {
    const ext = path.toLowerCase().split('.').pop();
    switch (ext) {
      case 'mp4': return 'video/mp4';
      case 'webm': return 'video/webm';
      case 'mov':
      case 'qt': return 'video/quicktime';
      default: return 'video/mp4';
    }
  }

  function renderPromotions(items) {
    promotionGrid.replaceChildren();
    if (!items.length) {
      promotionStatus.hidden = false;
      promotionStatus.textContent = "No promotions are running right now. Check back soon.";
      promotionGrid.append(promotionStatus);
      return;
    }

    promotionStatus.hidden = true;
    items.forEach((item) => {
      const card = document.createElement("article");
      card.className = "promotion-card";
      const copy = document.createElement("div");
      copy.className = "promotion-copy";
      const title = document.createElement("h3");
      title.textContent = item.title;
      const description = document.createElement("p");
      description.textContent = item.description || "";
      copy.append(title, description);
      
      let media;
      if (item.media_type === "video") {
        media = document.createElement("video");
        media.controls = true;
        media.muted = true;
        media.loading = "lazy";
        const source = document.createElement("source");
        source.src = marketingImageUrl(item.object_path);
        source.type = getVideoMimeType(item.object_path);
        media.append(source);
      } else {
        media = document.createElement("img");
        media.src = marketingImageUrl(item.object_path);
        media.alt = item.title;
        media.loading = "lazy";
      }
      
      const href = safePromotionHref(item.target_url);
      if (href) {
        const link = document.createElement("a");
        link.href = href;
        if (/^https:\/\//i.test(href) && new URL(href).origin !== window.location.origin) {
          link.target = "_blank";
          link.rel = "noopener noreferrer";
        }
        const callToAction = document.createElement("span");
        callToAction.className = "promotion-link";
        callToAction.textContent = "Learn more";
        copy.append(callToAction);
        link.append(media, copy);
        card.append(link);
      } else {
        card.append(media, copy);
      }
      promotionGrid.append(card);
    });
  }

  function showGalleryImage(index) {
    const item = galleryItems[index];
    if (!item) return;
    galleryIndex = index;
    
    if (item.media_type === "video") {
      galleryImage.hidden = true;
      galleryVideoSource.src = marketingImageUrl(item.object_path);
      galleryVideoSource.type = getVideoMimeType(item.object_path);
      galleryVideo.hidden = false;
      galleryVideo.load();
    } else {
      galleryVideo.hidden = true;
      galleryImage.src = marketingImageUrl(item.object_path);
      galleryImage.alt = item.alt_text || "";
      galleryImage.hidden = false;
    }
    
    galleryCaption.textContent = item.title || "";
    galleryCaption.hidden = !item.title;
    galleryStatus.hidden = true;
  }

  function showRandomGalleryImage() {
    if (!galleryItems.length) return;
    if (galleryItems.length === 1) {
      showGalleryImage(0);
      return;
    }
    let nextIndex = Math.floor(Math.random() * galleryItems.length);
    if (nextIndex === galleryIndex) nextIndex = (nextIndex + 1) % galleryItems.length;
    showGalleryImage(nextIndex);
  }

  function setGalleryRotation(paused) {
    galleryPaused = paused;
    if (galleryTimer) window.clearInterval(galleryTimer);
    galleryTimer = null;
    galleryPauseButton.textContent = galleryPaused ? "Resume rotation" : "Pause rotation";
    if (!galleryPaused && galleryItems.length > 1) {
      galleryTimer = window.setInterval(showRandomGalleryImage, 20000);
    }
  }

  galleryPauseButton.addEventListener("click", () => setGalleryRotation(!galleryPaused));
  galleryNextButton.addEventListener("click", showRandomGalleryImage);

  async function loadPromotions() {
    if (!backend?.configured) {
      promotionStatus.textContent = "Promotions are temporarily unavailable.";
      return;
    }
    const { data, error } = await backend.client
      .from("coconibz_promotions")
      .select("title,description,object_path,target_url,media_type")
      .eq("is_active", true)
      .order("created_at", { ascending: false });
    if (error) {
      promotionStatus.textContent = `Could not load promotions: ${error.message}`;
      return;
    }
    renderPromotions(Array.isArray(data) ? data : []);
  }

  async function loadGallery() {
    if (!backend?.configured) {
      galleryStatus.textContent = "The gallery is temporarily unavailable.";
      return;
    }
    const { data, error } = await backend.client
      .from("coconibz_gallery_images")
      .select("title,alt_text,object_path,media_type")
      .eq("is_active", true)
      .order("created_at", { ascending: false });
    if (error) {
      galleryStatus.textContent = `Could not load gallery images: ${error.message}`;
      return;
    }
    galleryItems = Array.isArray(data) ? data : [];
    if (!galleryItems.length) return;
    galleryPauseButton.disabled = galleryItems.length < 2;
    galleryNextButton.disabled = galleryItems.length < 2;
    showRandomGalleryImage();
    setGalleryRotation(galleryPaused);
  }

  loadPromotions().catch((error) => {
    promotionStatus.textContent = `Could not load promotions: ${error.message}`;
  });
  loadGallery().catch((error) => {
    galleryStatus.textContent = `Could not load gallery images: ${error.message}`;
  });
}

function initializeWeather() {
  const status = document.querySelector("#weather-status");
  const currentPanel = document.querySelector("#weather-current");
  const locationLabel = document.querySelector("#weather-location");
  const temperature = document.querySelector("#weather-temperature");
  const description = document.querySelector("#weather-description");
  const feelsLike = document.querySelector("#weather-feels-like");
  const humidity = document.querySelector("#weather-humidity");
  const wind = document.querySelector("#weather-wind");
  const updated = document.querySelector("#weather-updated");
  const locateButton = document.querySelector("#weather-use-location");
  const cityForm = document.querySelector("#weather-city-form");
  const cityInput = document.querySelector("#weather-city");
  let selectedLocation = null;
  let refreshTimer = null;

  const conditions = new Map([
    [0, "Clear sky"], [1, "Mainly clear"], [2, "Partly cloudy"], [3, "Overcast"],
    [45, "Fog"], [48, "Rime fog"], [51, "Light drizzle"], [53, "Drizzle"],
    [55, "Heavy drizzle"], [56, "Freezing drizzle"], [57, "Heavy freezing drizzle"],
    [61, "Light rain"], [63, "Rain"], [65, "Heavy rain"], [66, "Freezing rain"],
    [67, "Heavy freezing rain"], [71, "Light snow"], [73, "Snow"], [75, "Heavy snow"],
    [77, "Snow grains"], [80, "Light showers"], [81, "Rain showers"], [82, "Heavy showers"],
    [85, "Snow showers"], [86, "Heavy snow showers"], [95, "Thunderstorm"],
    [96, "Thunderstorm with hail"], [99, "Heavy thunderstorm with hail"],
  ]);

  function setStatus(text, isError = false) {
    status.textContent = text;
    status.classList.toggle("is-error", isError);
    status.hidden = !text;
  }

  async function fetchWeather(location) {
    setStatus("Getting the latest weather...");
    const url = new URL("https://api.open-meteo.com/v1/forecast");
    url.searchParams.set("latitude", String(location.latitude));
    url.searchParams.set("longitude", String(location.longitude));
    url.searchParams.set("current", "temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m");
    url.searchParams.set("timezone", "auto");
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Weather service returned ${response.status}.`);
    const result = await response.json();
    if (!result.current) throw new Error("The weather service returned no current conditions.");
    locationLabel.textContent = location.name;
    temperature.textContent = `${Math.round(result.current.temperature_2m)}°C`;
    description.textContent = conditions.get(result.current.weather_code) || "Current conditions";
    feelsLike.textContent = `${Math.round(result.current.apparent_temperature)}°C`;
    humidity.textContent = `${Math.round(result.current.relative_humidity_2m)}%`;
    wind.textContent = `${Math.round(result.current.wind_speed_10m)} km/h`;
    const updateTime = result.current.time?.split("T")[1] || "";
    updated.textContent = `Updated ${updateTime}${result.timezone ? ` · ${result.timezone}` : ""}.`;
    currentPanel.hidden = false;
    setStatus("");
    selectedLocation = location;
    if (refreshTimer) window.clearInterval(refreshTimer);
    refreshTimer = window.setInterval(() => {
      if (selectedLocation) fetchWeather(selectedLocation).catch((error) => setStatus(`Could not refresh weather: ${error.message}`, true));
    }, 15 * 60 * 1000);
  }

  locateButton.addEventListener("click", () => {
    if (!navigator.geolocation) {
      setStatus("Location access is not available in this browser. Enter a city instead.", true);
      cityInput.focus();
      return;
    }
    locateButton.disabled = true;
    setStatus("Requesting permission to use your location...");
    navigator.geolocation.getCurrentPosition((position) => {
      const location = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        name: "Your location",
      };
      fetchWeather(location).catch((error) => setStatus(`Could not load weather: ${error.message}`, true))
        .finally(() => { locateButton.disabled = false; });
    }, (error) => {
      const message = error.code === error.PERMISSION_DENIED
        ? "Location permission was denied. Enter a city to see its weather."
        : "Could not read your location. Enter a city to see its weather.";
      setStatus(message, true);
      cityInput.focus();
      locateButton.disabled = false;
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 });
  });

  cityForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submitButton = cityForm.querySelector("button");
    submitButton.disabled = true;
    setStatus("Looking up the city...");
    try {
      const lookupUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
      lookupUrl.searchParams.set("name", cityInput.value.trim());
      lookupUrl.searchParams.set("count", "1");
      lookupUrl.searchParams.set("language", "en");
      lookupUrl.searchParams.set("format", "json");
      const lookupResponse = await fetch(lookupUrl);
      if (!lookupResponse.ok) throw new Error(`City lookup returned ${lookupResponse.status}.`);
      const lookup = await lookupResponse.json();
      const place = lookup.results?.[0];
      if (!place) throw new Error("No matching city was found. Check the spelling and try again.");
      const location = {
        latitude: place.latitude,
        longitude: place.longitude,
        name: [place.name, place.country].filter(Boolean).join(", "),
      };
      await fetchWeather(location);
    } catch (error) {
      setStatus(`Could not load weather: ${error.message}`, true);
    } finally {
      submitButton.disabled = false;
    }
  });

  if (navigator.permissions?.query) {
    navigator.permissions.query({ name: "geolocation" }).then((permission) => {
      if (permission.state === "granted") locateButton.click();
    }).catch((error) => {
      setStatus(`Could not check saved location permission: ${error.message}. You can still choose a location manually.`);
    });
  }
}

document.querySelectorAll(".location-card").forEach(registerLocationCard);

initializePublicPickupOptions().catch((error) => {
  shopLoadStatus.textContent = `Could not load pickup shops. ${error.message}`;
  restorePendingOrder();
  updateWhatsAppLinks();
  updateFulfillmentFields();
  updateCombinedOrder();
});
initializeHomepageMarketing();
initializeWeather();

if (backend?.configured) {
  backend.client.auth.getSession().then(({ data, error }) => {
    if (error) throw error;
    currentSession = data.session;
    updateOrderAccountStatus();
  }).catch((error) => {
    orderAccountStatus.textContent = `Could not check your sign-in status: ${error.message}`;
  });
  backend.client.auth.onAuthStateChange((_event, session) => {
    currentSession = session;
    updateOrderAccountStatus();
  });
} else {
  updateOrderAccountStatus();
}

document.querySelectorAll(".footer-contact [data-whatsapp='general']").forEach((link) => {
  link.href = makeWhatsAppUrl("Hello COCONIBZ, I would like to get in touch. Please share the details.");
});

menuToggle.addEventListener("click", () => {
  const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
  menuToggle.setAttribute("aria-expanded", String(!isOpen));
  menuToggle.setAttribute("aria-label", isOpen ? "Open navigation menu" : "Close navigation menu");
  navMenu.classList.toggle("is-open", !isOpen);
  document.body.classList.toggle("menu-open", !isOpen);
});
navMenu.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", () => {
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "Open navigation menu");
    navMenu.classList.remove("is-open");
    document.body.classList.remove("menu-open");
  });
});
window.addEventListener("scroll", () => siteHeader.classList.toggle("is-scrolled", window.scrollY > 12), { passive: true });
document.querySelector("#current-year").textContent = String(new Date().getFullYear());

const revealItems = document.querySelectorAll(".reveal");
if ("IntersectionObserver" in window) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });
  revealItems.forEach((item) => revealObserver.observe(item));
} else {
  revealItems.forEach((item) => item.classList.add("is-visible"));
}