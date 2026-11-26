import "./supabase-client.js";
import { invokeEdgeFunction } from "./edge-function-client.js";

(() => {
  const backend = window.coconibzBackend;
  const message = document.querySelector("#ops-message");
  const dashboard = document.querySelector("#ops-dashboard");
  const tabs = document.querySelector("#ops-tabs");
  const content = document.querySelector("#ops-content");
  const state = {
    user: null,
    profile: null,
    shops: [],
    page: "overview",
    channel: null,
    createdRetailerInvite: null,
    preferredInviteShopId: null,
    preferredShopNameEditId: null,
  };
  const pageNames = {
    overview: "Overview",
    inventory: "Stock",
    sales: "Retail sales",
    orders: "Orders & deliveries",
    payments: "Payments",
    finance: "Finance",
    retailers: "Retailers",
    customers: "Customers",
    feedback: "Customer feedback",
    audit: "Audit log",
    marketing: "Marketing",
  };

  function node(tag, className = "", text = "") {
    const result = document.createElement(tag);
    if (className) result.className = className;
    if (text !== null && text !== undefined) result.textContent = String(text);
    return result;
  }

  function textCell(row, value) {
    const cell = node("td");
    cell.textContent = value === null || value === undefined || value === "" ? "—" : String(value);
    row.append(cell);
    return cell;
  }

  function money(value) {
    return `GHS ${Number(value || 0).toFixed(2)}`;
  }

  function time(value) {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.valueOf()) ? "—" : date.toLocaleString();
  }

  function label(value) {
    return String(value || "").replaceAll("_", " ");
  }

  function setMessage(text, isError = false) {
    message.classList.toggle("is-error", isError);
    message.replaceChildren();
    message.append(document.createTextNode(text));
  }

  function showError(error, target = message) {
    const errorText = error && error.message ? error.message : "The request failed. Please try again.";
    target.classList.add("is-error");
    target.textContent = errorText;
  }

  function field(title, control) {
    const wrapper = node("label", "ops-field", title);
    wrapper.append(control);
    return wrapper;
  }

  function input(type, placeholder = "") {
    const control = node("input");
    control.type = type;
    control.placeholder = placeholder;
    return control;
  }

  function select(options) {
    const control = node("select");
    options.forEach(([value, name]) => {
      const option = node("option", "", name);
      option.value = value;
      control.append(option);
    });
    return control;
  }

  function makeTable(headers, rows, emptyText) {
    const wrap = node("div", "ops-table-wrap");
    const table = node("table", "ops-table");
    const thead = node("thead");
    const heading = node("tr");
    headers.forEach((value) => heading.append(node("th", "", value)));
    thead.append(heading);
    const tbody = node("tbody");
    if (rows.length === 0) {
      const emptyRow = node("tr");
      const empty = node("td", "ops-empty", emptyText);
      empty.colSpan = headers.length;
      emptyRow.append(empty);
      tbody.append(emptyRow);
    } else {
      rows.forEach((row) => tbody.append(row));
    }
    table.append(thead, tbody);
    wrap.append(table);
    return wrap;
  }

  function row(values) {
    const tr = node("tr");
    values.forEach((value) => {
      if (value instanceof Node) tr.append(value);
      else textCell(tr, value);
    });
    return tr;
  }

  async function signedProfilePhotos(profiles) {
    const paths = [...new Set(profiles.map((profile) => profile.avatar_path).filter(Boolean))];
    if (!paths.length) return new Map();
    const { data, error } = await backend.client.storage
      .from("profile-photos")
      .createSignedUrls(paths, 3600);
    if (error) throw error;
    const urls = new Map();
    (data || []).forEach((item) => {
      if (item.error) throw new Error(`Could not load a profile photo: ${item.error}`);
      if (item.path && item.signedUrl) urls.set(item.path, item.signedUrl);
    });
    return urls;
  }

  function profileNameCell(name, avatarPath, photoUrls) {
    const wrapper = node("div", "ops-profile-cell");
    const imageUrl = avatarPath ? photoUrls.get(avatarPath) : null;
    if (imageUrl) {
      const avatar = node("img", "ops-profile-avatar");
      avatar.src = imageUrl;
      avatar.alt = `${name || "Account"} profile photo`;
      avatar.loading = "lazy";
      wrapper.append(avatar);
    }
    wrapper.append(node("span", "", name || "Unnamed account"));
    return wrapper;
  }

  function section(title, subtitle = "") {
    const header = node("div", "ops-section-heading");
    header.append(node("h2", "", title));
    if (subtitle) header.append(node("p", "portal-subtitle", subtitle));
    return header;
  }

  function card(title, body, subtitle = "") {
    const panel = node("section", "ops-panel");
    panel.append(section(title, subtitle), body);
    return panel;
  }

  function metric(title, value, note = "") {
    const box = node("article", "ops-metric");
    box.append(node("span", "", title), node("strong", "", value));
    if (note) box.append(node("small", "", note));
    return box;
  }

  async function loadRows(tableName, columns, configure) {
    let query = backend.client.from(tableName).select(columns);
    if (configure) query = configure(query);
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }

  function availableShopOptions() {
    return state.shops.map((shop) => [shop.id, shop.name]);
  }

  function shopName(shopId) {
    return state.shops.find((shop) => shop.id === shopId)?.name || "Unassigned delivery";
  }

  async function refreshShopNames() {
    const { data: shopRows, error } = await backend.client.from("shops").select("id,name").order("name");
    if (error) {
      showError(error);
      return;
    }
    if (!Array.isArray(shopRows)) {
      showError(new Error("The updated shop list was not returned."));
      return;
    }
    if (state.profile.role === "admin") {
      state.shops = shopRows;
    } else {
      const assignedShopIds = new Set(state.shops.map((shop) => shop.id));
      state.shops = shopRows.filter((shop) => assignedShopIds.has(shop.id));
    }
    const shopText = state.profile.role === "admin"
      ? "Admin access · all shops"
      : `Retailer access · ${state.shops.map((shop) => shop.name).join(", ")}`;
    document.querySelector("#ops-role-note").textContent =
      `Welcome, ${state.profile.full_name || state.profile.role}. ${shopText}.`;
    await renderPage();
  }

  async function renderPage() {
    content.replaceChildren(node("p", "ops-loading", "Loading…"));
    try {
      if (state.page === "overview") await renderOverview();
      else if (state.page === "inventory") await renderInventory();
      else if (state.page === "sales") await renderSales();
      else if (state.page === "orders") await renderOrders();
      else if (state.page === "payments") await renderPayments();
      else if (state.page === "finance") await renderFinance();
      else if (state.page === "retailers") await renderRetailers();
      else if (state.page === "customers") await renderCustomers();
      else if (state.page === "feedback") await renderFeedback();
      else if (state.page === "audit") await renderAudit();
      else if (state.page === "marketing") await renderMarketing();
    } catch (error) {
      content.replaceChildren(node("p", "portal-message is-error", error.message || "Could not load this section."));
    }
  }

  async function renderOverview() {
    const [orders, inventory, sales, stockSummaryResult, stockMovements, products, shopPrices] = await Promise.all([
      loadRows("orders", "id,shop_id,customer_name,customer_phone,fulfillment,delivery_area,delivery_address,status,financial_status,total,created_at", (query) =>
        query.order("created_at", { ascending: false }).limit(100)),
      loadRows("shop_inventory", "shop_id,product_key,quantity_on_hand"),
      loadRows("retailer_sales", "shop_id,total_amount,sold_at", (query) =>
        query.order("sold_at", { ascending: false }).limit(100)),
      backend.client.rpc("coconibz_stock_supply_summary"),
      loadRows("stock_movements", "shop_id,product_key,movement_type,quantity_change,supply_unit_price,supply_total,note,created_at", (query) =>
        query.order("created_at", { ascending: false }).limit(50)),
      loadRows("coconibz_products", "product_key,name"),
      loadRows("shop_product_prices", "shop_id,product_key,unit_price"),
    ]);
    if (stockSummaryResult.error) throw stockSummaryResult.error;
    const openOrders = orders.filter((order) => !["completed", "cancelled"].includes(order.status)).length;
    const paymentFollowUp = orders.filter((order) => order.financial_status !== "paid").length;
    const lowStock = inventory.filter((item) => item.quantity_on_hand <= 5).length;
    const retailerTotal = sales.reduce((sum, item) => sum + Number(item.total_amount), 0);
    const stockTotals = new Map();
    inventory.forEach((item) => {
      stockTotals.set(item.shop_id, (stockTotals.get(item.shop_id) || 0) + Number(item.quantity_on_hand));
    });
    const productNames = new Map(products.map((product) => [product.product_key, product.name]));
    const wholesaleRates = new Map();
    shopPrices.forEach((price) => wholesaleRates.set(price.shop_id, Number(price.unit_price)));
    const stockSummary = (stockSummaryResult.data || []).slice().sort((left, right) =>
      shopName(left.shop_id).localeCompare(shopName(right.shop_id))
    );
    const metrics = node("div", "ops-metrics");
    metrics.append(
      metric("Open orders", openOrders, "Among the 100 most recent orders"),
      metric("Payment follow-up", paymentFollowUp, "Recent orders not marked paid"),
      metric("Low-stock lines", lowStock, "Five units or fewer"),
      metric("Recent retailer sales", money(retailerTotal), "Latest 100 sale records")
    );
    const intro = node("p", "portal-subtitle", "Operational summaries update from the shared Supabase database while this page is open. AI forecasts are not enabled.");
    const orderRows = orders.slice(0, 10).map((order) => row([
      time(order.created_at),
      order.customer_name,
      order.fulfillment === "delivery"
        ? `${order.delivery_area || "Area not set"} · ${order.delivery_address || "Address missing"}`
        : shopName(order.shop_id),
      money(order.total),
      label(order.status),
      label(order.financial_status),
    ]));
    const stockSupplyRows = stockSummary.map((shop) => row([
      shopName(shop.shop_id),
      money(wholesaleRates.get(shop.shop_id) ?? 12),
      Number(shop.units_supplied),
      stockTotals.get(shop.shop_id) || 0,
      time(shop.last_supplied_at),
      time(shop.last_activity_at),
    ]));
    const stockMovementRows = stockMovements.map((movement) => row([
      time(movement.created_at),
      shopName(movement.shop_id),
      productNames.get(movement.product_key) || movement.product_key,
      label(movement.movement_type),
      movement.quantity_change > 0 ? `+${movement.quantity_change}` : movement.quantity_change,
      movement.supply_unit_price === null ? "—" : money(movement.supply_unit_price),
      movement.supply_total === null ? "—" : money(movement.supply_total),
      movement.note,
    ]));
    content.replaceChildren(
      intro,
      metrics,
      card(
        "Stock supplied by retailer",
        makeTable(
          ["Retailer / shop", "Wholesale price / bottle", "Total supplied (units)", "Current stock (units)", "Last supplied", "Last stock activity"],
          stockSupplyRows,
          "No retailer stock activity has been recorded."
        ),
        "Totals include restocks and incoming transfers. Current stock and activity dates also update when a retailer records sales or fulfills pickup orders."
      ),
      card(
        "Recent stock activity",
        makeTable(
          ["Date", "Retailer / shop", "Product", "Activity", "Units", "Rate / bottle", "Supply value", "Note"],
          stockMovementRows,
          "No stock movements have been recorded."
        ),
        "Latest 50 stock movements, including supplies, sales, and order fulfillment. New supplies record their wholesale rate; older entries are not repriced."
      ),
      card("Latest orders and deliveries", makeTable(
        ["Placed", "Customer", "Shop / delivery", "Total", "Order status", "Payment"],
        orderRows,
        "No orders have been recorded."
      ))
    );
  }

  async function renderInventory() {
    const [inventory, products, prices] = await Promise.all([
      loadRows("shop_inventory", "shop_id,product_key,quantity_on_hand,updated_at"),
      loadRows("coconibz_products", "product_key,name,is_active", (query) => query.order("name")),
      loadRows("shop_product_prices", "shop_id,product_key,unit_price"),
    ]);
    const priceByShopProduct = new Map(
      prices.map((price) => [`${price.shop_id}:${price.product_key}`, Number(price.unit_price)])
    );
    const shopWholesalePrices = new Map();
    prices.forEach((price) => {
      if (!shopWholesalePrices.has(price.shop_id)) {
        shopWholesalePrices.set(price.shop_id, Number(price.unit_price));
      }
    });
    const sections = [];
    if (state.profile.role === "admin") {
      const activeProducts = products.filter((item) => item.is_active);
      const shop = select(availableShopOptions());
      const note = input("text", "Batch or delivery note (optional)");
      const quantityInputs = new Map();
      const priceLabels = new Map();
      const quantities = node("div", "ops-restock-grid");
      const estimate = node("p", "ops-restock-total");
      function wholesalePrice(productKey) {
        return priceByShopProduct.get(`${shop.value}:${productKey}`) ?? 12;
      }
      function updateRestockEstimate() {
        let totalUnits = 0;
        let totalValue = 0;
        activeProducts.forEach((product) => {
          const quantity = Number(quantityInputs.get(product.product_key).value);
          if (!Number.isInteger(quantity) || quantity <= 0) return;
          totalUnits += quantity;
          totalValue += quantity * wholesalePrice(product.product_key);
        });
        const bottleLabel = totalUnits === 1 ? "bottle" : "bottles";
        estimate.textContent = `Estimated wholesale value: ${money(totalValue)} · ${totalUnits} ${bottleLabel}`;
      }
      activeProducts.forEach((product) => {
        const quantity = input("number", "0");
        quantity.min = "0";
        quantity.step = "1";
        quantity.value = "0";
        quantity.setAttribute("aria-label", `Quantity to add for ${product.name}`);
        quantityInputs.set(product.product_key, quantity);
        const quantityField = field(
          `${product.name} · ${money(wholesalePrice(product.product_key))} / bottle`,
          quantity
        );
        priceLabels.set(product.product_key, quantityField.firstChild);
        quantity.addEventListener("input", updateRestockEstimate);
        quantities.append(quantityField);
      });
      shop.addEventListener("change", () => {
        activeProducts.forEach((product) => {
          priceLabels.get(product.product_key).textContent =
            `${product.name} · ${money(wholesalePrice(product.product_key))} / bottle`;
        });
        updateRestockEstimate();
      });
      updateRestockEstimate();
      const form = node("form", "ops-form ops-restock-form");
      const feedback = node("p", "ops-form-message");
      const save = node("button", "button button-primary", "Restock selected flavors");
      save.type = "submit";
      form.append(field("Retailer / shop", shop), field("Batch or delivery note (optional)", note), quantities, estimate, feedback, save);
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        feedback.classList.remove("is-error");
        feedback.textContent = "";
        const movements = [];
        for (const product of activeProducts) {
          const value = quantityInputs.get(product.product_key).value.trim();
          if (!value) continue;
          const quantity = Number(value);
          if (!Number.isInteger(quantity) || quantity < 0) {
            showError(new Error(`Enter a whole number of zero or more for ${product.name}.`), feedback);
            return;
          }
          if (quantity > 0) {
            movements.push({
              shop_id: shop.value,
              product_key: product.product_key,
              movement_type: "restock",
              quantity_change: quantity,
              note: note.value.trim() || null,
              created_by: state.user.id,
            });
          }
        }
        if (movements.length === 0) {
          showError(new Error("Enter a quantity for at least one flavor."), feedback);
          return;
        }

        save.disabled = true;
        try {
          const { error } = await backend.client.from("stock_movements").insert(movements);
          if (error) {
            showError(error, feedback);
            return;
          }
          setMessage(`Restock recorded for ${movements.length} flavor${movements.length === 1 ? "" : "s"}.`);
          await renderPage();
        } catch (error) {
          showError(error, feedback);
        } finally {
          save.disabled = false;
        }
      });
      sections.push(card("Restock retailer stock", form, "Wholesale prices are applied automatically. Enter quantities for one shop and submit them together; zero quantities are skipped."));
    }
    const inventoryByShop = new Map();
    inventory.forEach((item) => {
      let shopStock = inventoryByShop.get(item.shop_id);
      if (!shopStock) {
        shopStock = { products: new Map(), updatedAt: null };
        inventoryByShop.set(item.shop_id, shopStock);
      }
      shopStock.products.set(item.product_key, item);
      if (!shopStock.updatedAt || new Date(item.updated_at) > new Date(shopStock.updatedAt)) {
        shopStock.updatedAt = item.updated_at;
      }
    });
    const stockRows = state.shops.map((shop) => {
      const shopStock = inventoryByShop.get(shop.id);
      const productCells = products.map((product) => {
        const cell = node("td");
        const item = shopStock?.products.get(product.product_key);
        if (!item) {
          cell.append(node("span", "ops-stock-missing", "—"));
          return cell;
        }
        const summary = node("div", "ops-stock-summary");
        summary.append(
          node("strong", "ops-stock-quantity", item.quantity_on_hand),
          item.quantity_on_hand <= 5
            ? node("span", "ops-pill ops-low", "Low stock")
            : node("span", "ops-pill", "In stock")
        );
        cell.append(summary);
        return cell;
      });
      const totalStock = products.reduce((sum, product) => {
        const item = shopStock?.products.get(product.product_key);
        return sum + Number(item ? item.quantity_on_hand : 0);
      }, 0);
      return row([
        shop.name,
        ...productCells,
        node("strong", "ops-stock-rate", `${money(shopWholesalePrices.get(shop.id) ?? 12)} / bottle`),
        node("strong", "ops-stock-total", totalStock),
        time(shopStock?.updatedAt),
      ]);
    });
    const stockTable = makeTable(
      ["Retailer / shop", ...products.map((product) => product.name), "Wholesale price / bottle", "Total units", "Last updated"],
      stockRows,
      "No retailer stock records are available yet."
    );
    stockTable.querySelector(".ops-table").classList.add("ops-stock-table");
    sections.push(card("Stock remaining by retailer", stockTable));
    content.replaceChildren(...sections);
  }

  async function renderSales() {
    const [sales, items, products, inventory] = await Promise.all([
      loadRows("retailer_sales", "id,shop_id,total_amount,payment_method,note,sold_at,recorded_by", (query) => query.order("sold_at", { ascending: false }).limit(100)),
      loadRows("retailer_sale_items", "sale_id,product_key,product_name,quantity,line_total"),
      loadRows("coconibz_products", "product_key,name,unit_price,is_active", (query) => query.eq("is_active", true).order("name")),
      loadRows("shop_inventory", "shop_id,product_key,quantity_on_hand"),
    ]);
    const availableByShopProduct = new Map(
      inventory.map((item) => [`${item.shop_id}:${item.product_key}`, Number(item.quantity_on_hand)])
    );
    const itemGroups = new Map();
    items.forEach((item) => {
      const group = itemGroups.get(item.sale_id) || [];
      group.push(item);
      itemGroups.set(item.sale_id, group);
    });
    const form = node("form", "ops-form");
    const shop = select(availableShopOptions());
    const method = select([["", "Payment method not recorded"], ["cash", "Cash"], ["mobile_money", "Mobile Money"], ["other", "Other"]]);
    const note = input("text", "Optional sale note");
    const quantityInputs = new Map();
    const availabilityLabels = new Map();
    const productFields = node("div", "ops-product-quantities");
    products.forEach((product) => {
      const quantity = input("number", "0");
      quantity.min = "0";
      quantity.step = "1";
      quantity.value = "0";
      quantity.className = "ops-quantity";
      const availability = node("small", "ops-subline");
      const productField = field(`${product.name} · ${money(product.unit_price)}`, quantity);
      productField.append(availability);
      quantityInputs.set(product.product_key, quantity);
      availabilityLabels.set(product.product_key, availability);
      productFields.append(productField);
    });
    function availableStock(productKey) {
      return availableByShopProduct.get(`${shop.value}:${productKey}`) || 0;
    }
    function updateAvailability() {
      products.forEach((product) => {
        const available = availableStock(product.product_key);
        quantityInputs.get(product.product_key).max = String(available);
        availabilityLabels.get(product.product_key).textContent =
          `${available} bottle${available === 1 ? "" : "s"} available`;
      });
    }
    shop.addEventListener("change", updateAvailability);
    updateAvailability();
    const feedback = node("p", "ops-form-message");
    const save = node("button", "button button-primary", "Record sale and update stock");
    save.type = "submit";
    form.append(field("Retailer / shop", shop), field("Payment method", method), field("Note", note), productFields, feedback, save);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const saleItems = [...quantityInputs.entries()]
        .map(([productKey, control]) => ({ product_key: productKey, quantity: Number(control.value) }))
        .filter((item) => item.quantity > 0);
      if (!saleItems.length) {
        showError({ message: "Enter a quantity for at least one product." }, feedback);
        return;
      }
      const invalidQuantity = saleItems.find((item) => !Number.isInteger(item.quantity));
      if (invalidQuantity) {
        showError({ message: "Sale quantities must be whole numbers of bottles." }, feedback);
        return;
      }
      const insufficientStock = saleItems.find((item) => item.quantity > availableStock(item.product_key));
      if (insufficientStock) {
        const product = products.find((item) => item.product_key === insufficientStock.product_key);
        showError({
          message: `Not enough ${product?.name || "product"} in stock: ${availableStock(insufficientStock.product_key)} available, ${insufficientStock.quantity} requested.`,
        }, feedback);
        return;
      }
      save.disabled = true;
      const { error } = await backend.client.rpc("coconibz_record_retailer_sale", {
        p_shop_id: shop.value,
        p_items: saleItems,
        p_payment_method: method.value || null,
        p_note: note.value.trim() || null,
      });
      save.disabled = false;
      if (error) {
        showError(error, feedback);
        return;
      }
      setMessage("Retailer sale saved and stock deducted.");
      await renderPage();
    });
    const shopMap = new Map(state.shops.map((item) => [item.id, item.name]));
    const saleRows = sales.map((sale) => row([
      time(sale.sold_at),
      shopMap.get(sale.shop_id) || sale.shop_id,
      (itemGroups.get(sale.id) || []).map((item) => `${item.product_name} × ${item.quantity}`).join(", "),
      money(sale.total_amount),
      label(sale.payment_method || "not recorded"),
      sale.note,
    ]));
    content.replaceChildren(
      card("Record a retailer sale", form, "Retail sales to customers remain GHS 12 per bottle. Saving a sale writes an audit entry and deducts the sold quantities from that shop's stock."),
      card("Recent retailer sales", makeTable(["Date", "Shop", "Items", "Total", "Payment", "Note"], saleRows, "No retailer sales have been recorded."))
    );
  }

  async function renderFinance() {
    if (state.profile.role === "retailer") {
      await renderRetailerFinance();
      return;
    }
    if (state.profile.role !== "admin") {
      content.replaceChildren(node("p", "portal-message is-error", "Finance details are restricted to admins."));
      return;
    }

    const [summaryResult, payments] = await Promise.all([
      backend.client.rpc("coconibz_retailer_finance_summary"),
      loadRows("retailer_payments", "id,shop_id,amount,paid_at,note,created_at", (query) =>
        query.order("paid_at", { ascending: false }).order("created_at", { ascending: false })),
    ]);
    if (summaryResult.error) throw summaryResult.error;

    const summaries = summaryResult.data || [];
    const balances = new Map(summaries.map((item) => [item.shop_id, Number(item.balance_due)]));
    const summaryRows = summaries.map((item) => row([
      shopName(item.shop_id),
      Number(item.opening_units),
      money(item.opening_balance),
      Number(item.supplied_units),
      money(item.supply_value),
      money(item.total_due),
      money(item.total_paid),
      money(item.balance_due),
    ]));
    const shop = select(availableShopOptions());
    const amount = input("number", "0.00");
    amount.min = "0.01";
    amount.step = "0.01";
    amount.required = true;
    const paidAt = input("date");
    paidAt.required = true;
    const today = new Date();
    paidAt.value = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    const note = input("text", "Optional payment note or reference");
    const preview = node("p", "ops-finance-preview");
    const feedback = node("p", "ops-form-message");
    const save = node("button", "button button-primary", "Record payment");
    save.type = "submit";
    function updateBalancePreview() {
      const currentBalance = balances.get(shop.value) || 0;
      const payment = Number(amount.value);
      if (!amount.value || !Number.isFinite(payment) || payment <= 0) {
        preview.textContent = `Current balance: ${money(currentBalance)}`;
        return;
      }
      const balanceAfter = currentBalance - payment;
      preview.textContent = balanceAfter < 0
        ? `Credit after payment: ${money(Math.abs(balanceAfter))}`
        : `Balance after payment: ${money(balanceAfter)}`;
    }
    shop.addEventListener("change", updateBalancePreview);
    amount.addEventListener("input", updateBalancePreview);
    updateBalancePreview();

    const form = node("form", "ops-form");
    form.append(
      field("Retailer / shop", shop),
      field("Amount paid (GHS)", amount),
      field("Payment date", paidAt),
      field("Note / reference", note),
      preview,
      feedback,
      save
    );
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      feedback.classList.remove("is-error");
      feedback.textContent = "";
      const amountText = amount.value.trim();
      if (!/^\d+(?:\.\d{1,2})?$/.test(amountText) || Number(amountText) <= 0) {
        showError(new Error("Enter a payment amount greater than zero with no more than two decimal places."), feedback);
        return;
      }
      if (!paidAt.value) {
        showError(new Error("Choose the payment date."), feedback);
        return;
      }

      save.disabled = true;
      try {
        const { error } = await backend.client.rpc("coconibz_record_retailer_payment", {
          p_shop_id: shop.value,
          p_amount: amountText,
          p_paid_at: paidAt.value,
          p_note: note.value.trim() || null,
        });
        if (error) {
          showError(error, feedback);
          return;
        }
        setMessage("Retailer payment recorded and balance updated.");
        await renderPage();
      } catch (error) {
        showError(error, feedback);
      } finally {
        save.disabled = false;
      }
    });

    const editShop = select(availableShopOptions());
    const editAmount = input("number", "0.00");
    editAmount.min = "0.01";
    editAmount.step = "0.01";
    editAmount.required = true;
    const editPaidAt = input("date");
    editPaidAt.required = true;
    const editNote = input("text", "Optional payment note or reference");
    const editFeedback = node("p", "ops-form-message");
    const updatePayment = node("button", "button button-primary", "Save changes");
    updatePayment.type = "submit";
    const cancelEdit = node("button", "button ops-payment-cancel", "Cancel");
    cancelEdit.type = "button";
    const editForm = node("form", "ops-form");
    editForm.append(
      field("Retailer / shop", editShop),
      field("Amount paid (GHS)", editAmount),
      field("Payment date", editPaidAt),
      field("Note / reference", editNote),
      editFeedback,
      updatePayment,
      cancelEdit
    );
    const editCard = card(
      "Edit retailer payment",
      editForm,
      "Corrections are recorded in the audit log."
    );
    editCard.hidden = true;
    let editingPaymentId = null;
    function closePaymentEditor() {
      editingPaymentId = null;
      editForm.reset();
      editCard.hidden = true;
    }
    cancelEdit.addEventListener("click", closePaymentEditor);
    editForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      editFeedback.classList.remove("is-error");
      editFeedback.textContent = "";
      const amountText = editAmount.value.trim();
      if (!editingPaymentId) {
        showError(new Error("Choose a payment to edit."), editFeedback);
        return;
      }
      if (!/^\d+(?:\.\d{1,2})?$/.test(amountText) || Number(amountText) <= 0) {
        showError(new Error("Enter a payment amount greater than zero with no more than two decimal places."), editFeedback);
        return;
      }
      if (!editPaidAt.value) {
        showError(new Error("Choose the payment date."), editFeedback);
        return;
      }

      updatePayment.disabled = true;
      try {
        const { error } = await backend.client.rpc("coconibz_update_retailer_payment", {
          p_payment_id: editingPaymentId,
          p_shop_id: editShop.value,
          p_amount: amountText,
          p_paid_at: editPaidAt.value,
          p_note: editNote.value.trim() || null,
        });
        if (error) {
          showError(error, editFeedback);
          return;
        }
        setMessage("Retailer payment updated and balance recalculated.");
        await renderPage();
      } catch (error) {
        showError(error, editFeedback);
      } finally {
        updatePayment.disabled = false;
      }
    });

    const paymentRows = payments.map((payment) => {
      const [year, month, day] = payment.paid_at.split("-").map(Number);
      const paymentDate = new Date(year, month - 1, day).toLocaleDateString();
      const actions = node("div", "ops-payment-actions");
      const editButton = node("button", "button ops-payment-edit", "Edit");
      editButton.type = "button";
      editButton.setAttribute("aria-label", `Edit payment for ${shopName(payment.shop_id)} on ${paymentDate}`);
      editButton.addEventListener("click", () => {
        editingPaymentId = payment.id;
        editShop.value = payment.shop_id;
        editAmount.value = String(payment.amount);
        editPaidAt.value = payment.paid_at;
        editNote.value = payment.note || "";
        editFeedback.textContent = "";
        editFeedback.classList.remove("is-error");
        editCard.hidden = false;
        editCard.scrollIntoView({ behavior: "smooth", block: "center" });
        editAmount.focus();
      });

      const deleteButton = node("button", "button ops-payment-delete", "Delete");
      deleteButton.type = "button";
      deleteButton.setAttribute("aria-label", `Delete payment for ${shopName(payment.shop_id)} on ${paymentDate}`);
      deleteButton.addEventListener("click", async () => {
        const confirmed = window.confirm(
          `Delete the ${money(payment.amount)} payment for ${shopName(payment.shop_id)} dated ${paymentDate}? It will no longer count toward the balance, but the audit log will retain the original record.`
        );
        if (!confirmed) return;

        deleteButton.disabled = true;
        try {
          const { error } = await backend.client.rpc("coconibz_delete_retailer_payment", {
            p_payment_id: payment.id,
          });
          if (error) {
            showError(error);
            return;
          }
          setMessage("Retailer payment deleted and balance recalculated.");
          await renderPage();
        } catch (error) {
          showError(error);
        } finally {
          deleteButton.disabled = false;
        }
      });
      actions.append(editButton, deleteButton);
      return row([
        paymentDate,
        shopName(payment.shop_id),
        money(payment.amount),
        payment.note,
        actions,
      ]);
    });
    content.replaceChildren(
      card(
        "Retailer balances",
        makeTable(
          ["Retailer / shop", "Opening stock (bottles)", "Opening balance", "New stock supplied (bottles)", "New supply value", "Total charged", "Payments received", "Balance left"],
          summaryRows,
          "No retailer accounts are available."
        ),
        "Opening balances value stock on hand at Finance setup using current retailer rates and assume it is unpaid. New restocks are added at their saved wholesale value; retailer sales do not reduce the balance."
      ),
      card("Record retailer payment", form, "Enter the amount, date, and optional reference. The balance preview updates before saving."),
      editCard,
      card(
        "Payment history",
        makeTable(["Payment date", "Retailer / shop", "Amount paid", "Note / reference", "Actions"], paymentRows, "No retailer payments have been recorded.")
      )
    );
  }

  async function renderRetailerFinance() {
    const shopIds = state.shops.map((shop) => shop.id);
    const [summaryResult, payments] = await Promise.all([
      backend.client.rpc("coconibz_retailer_own_finance_summary"),
      loadRows("retailer_payments", "shop_id,amount,paid_at,note", (query) =>
        query.in("shop_id", shopIds).order("paid_at", { ascending: false }).order("created_at", { ascending: false })),
    ]);
    if (summaryResult.error) throw summaryResult.error;

    const summaryRows = (summaryResult.data || []).map((item) => row([
      shopName(item.shop_id),
      Number(item.opening_units),
      money(item.opening_balance),
      Number(item.supplied_units),
      money(item.supply_value),
      money(item.total_due),
      money(item.total_paid),
      money(item.balance_due),
    ]));
    const paymentRows = payments.map((payment) => {
      const [year, month, day] = payment.paid_at.split("-").map(Number);
      return row([
        new Date(year, month - 1, day).toLocaleDateString(),
        shopName(payment.shop_id),
        money(payment.amount),
        payment.note,
      ]);
    });

    content.replaceChildren(
      node("p", "portal-subtitle", "This read-only view includes only shops assigned to your retailer account."),
      card(
        "Your retailer balance",
        makeTable(
          ["Shop", "Opening stock (bottles)", "Opening balance", "New stock supplied (bottles)", "New supply value", "Total charged", "Payments received", "Balance left"],
          summaryRows,
          "No finance records are available for your assigned shops."
        ),
        "Opening balances value stock on hand at Finance setup. New restocks are added at their saved wholesale value; retailer sales do not reduce the balance."
      ),
      card(
        "Recorded payments",
        makeTable(["Payment date", "Shop", "Amount paid", "Note / reference"], paymentRows, "No retailer payments have been recorded.")
      )
    );
  }

  async function renderRetailers() {
    if (state.profile.role !== "admin") {
      content.replaceChildren(node("p", "portal-message is-error", "Retailer management is restricted to admins."));
      return;
    }

    const shopNameInput = input("text", "Shop name");
    shopNameInput.required = true;
    shopNameInput.maxLength = 120;
    const shopAddressInput = input("text", "Street address, landmark, or GPS pin");
    shopAddressInput.required = true;
    shopAddressInput.maxLength = 240;
    const shopWhatsappInput = input("tel", "+233...");
    const shopMapInput = input("url", "https://maps.google.com/...");
    shopMapInput.pattern = "https://.+";
    shopMapInput.title = "Enter an HTTPS map link";
    const shopHoursInput = input("text", "e.g. Mon-Sat, 8am-6pm");
    shopHoursInput.maxLength = 120;
    const shopPriceInput = input("number", "12.00");
    shopPriceInput.min = "0.01";
    shopPriceInput.step = "0.01";
    shopPriceInput.value = "12.00";
    shopPriceInput.required = true;
    const shopCreateFeedback = node("p", "ops-form-message");
    const shopCreateButton = node("button", "button button-primary", "Create shop");
    shopCreateButton.type = "submit";
    const shopCreateForm = node("form", "ops-form");
    shopCreateForm.append(
      field("Shop name", shopNameInput),
      field("Location / address", shopAddressInput),
      field("WhatsApp number (optional)", shopWhatsappInput),
      field("Google Maps link (optional)", shopMapInput),
      field("Opening hours (optional)", shopHoursInput),
      field("Wholesale price per bottle (GHS)", shopPriceInput),
      shopCreateFeedback,
      shopCreateButton
    );
    shopCreateForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      shopCreateFeedback.classList.remove("is-error");
      shopCreateFeedback.textContent = "";
      shopCreateButton.disabled = true;
      try {
        const { data: shopId, error } = await backend.client.rpc("coconibz_admin_create_shop", {
          p_name: shopNameInput.value.trim(),
          p_address: shopAddressInput.value.trim(),
          p_whatsapp_number: shopWhatsappInput.value.trim() || null,
          p_map_url: shopMapInput.value.trim() || null,
          p_opening_hours: shopHoursInput.value.trim() || null,
          p_wholesale_price: shopPriceInput.value,
        });
        if (error) {
          showError(error, shopCreateFeedback);
          return;
        }
        if (typeof shopId !== "string" || !shopId) {
          showError(new Error("The shop was created, but its ID was not returned. Reload the page before creating another shop."), shopCreateFeedback);
          return;
        }
        const createdShopName = shopNameInput.value.trim();
        state.shops = [...state.shops, { id: shopId, name: createdShopName }]
          .sort((left, right) => left.name.localeCompare(right.name));
        state.preferredInviteShopId = shopId;
        state.preferredShopNameEditId = shopId;
        setMessage(`Shop "${createdShopName}" created. It is ready for retailer assignments and public pickup.`);
        await renderPage();
      } catch (error) {
        showError(error, shopCreateFeedback);
      } finally {
        shopCreateButton.disabled = false;
      }
    });

    const editShopSelect = select(availableShopOptions());
    if (state.preferredShopNameEditId) editShopSelect.value = state.preferredShopNameEditId;
    const editShopNameInput = input("text", "Updated shop name");
    editShopNameInput.required = true;
    editShopNameInput.maxLength = 120;
    const shopNameForSelection = () => state.shops.find((shop) => shop.id === editShopSelect.value);
    editShopNameInput.value = shopNameForSelection()?.name || "";
    editShopSelect.addEventListener("change", () => {
      editShopNameInput.value = shopNameForSelection()?.name || "";
    });
    const editShopFeedback = node("p", "ops-form-message");
    const editShopButton = node("button", "button button-primary", "Save shop name");
    editShopButton.type = "submit";
    const editShopForm = node("form", "ops-form");
    editShopForm.append(
      field("Shop", editShopSelect),
      field("Shop name", editShopNameInput),
      editShopFeedback,
      editShopButton
    );
    editShopForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      editShopFeedback.classList.remove("is-error");
      editShopFeedback.textContent = "";
      editShopButton.disabled = true;
      const currentShop = shopNameForSelection();
      try {
        const { data: updatedName, error } = await backend.client.rpc("coconibz_admin_update_shop_name", {
          p_shop_id: editShopSelect.value,
          p_name: editShopNameInput.value.trim(),
        });
        if (error) {
          showError(error, editShopFeedback);
          return;
        }
        if (typeof updatedName !== "string" || !updatedName) {
          showError(new Error("The shop name was not returned. Reload the page before trying again."), editShopFeedback);
          return;
        }
        state.shops = state.shops.map((shop) =>
          shop.id === editShopSelect.value ? { ...shop, name: updatedName } : shop
        ).sort((left, right) => left.name.localeCompare(right.name));
        state.preferredShopNameEditId = editShopSelect.value;
        setMessage(`Shop name updated from "${currentShop?.name || "shop"}" to "${updatedName}". Existing assignments and records are unchanged.`);
        await renderPage();
      } catch (error) {
        showError(error, editShopFeedback);
      } finally {
        editShopButton.disabled = false;
      }
    });

    const [retailerResult, invites] = await Promise.all([
      backend.client.rpc("coconibz_admin_list_retailers"),
      loadRows("retailer_invite_codes", "id,shop_id,created_at,used_at,revoked_at", (query) =>
        query.order("created_at", { ascending: false })),
    ]);
    if (retailerResult.error) throw retailerResult.error;
    const retailers = retailerResult.data || [];
    const retailerProfiles = retailers.length
      ? await loadRows("profiles", "id,avatar_path", (query) =>
        query.in("id", retailers.map((retailer) => retailer.user_id)))
      : [];
    const retailerPhotoUrls = await signedProfilePhotos(retailerProfiles);

    const inviteShop = select(availableShopOptions());
    if (state.preferredInviteShopId) inviteShop.value = state.preferredInviteShopId;
    const createFeedback = node("p", "ops-form-message");
    const createButton = node("button", "button button-primary", "Create one-time code");
    createButton.type = "submit";
    createButton.disabled = Boolean(state.createdRetailerInvite);
    const createForm = node("form", "ops-form");
    createForm.append(field("Retailer shop", inviteShop), createFeedback, createButton);

    const generatedCode = node("div", "ops-generated-invite");
    generatedCode.hidden = !state.createdRetailerInvite;
    if (state.createdRetailerInvite) {
      generatedCode.append(
        node("p", "", `Share this one-time code with the retailer for ${shopName(state.createdRetailerInvite.shopId)}. Copy it now; if it is lost, revoke it and create a replacement.`)
      );
      const codeLine = node("div", "ops-generated-invite-code");
      codeLine.append(node("code", "", state.createdRetailerInvite.code));
      const copyButton = node("button", "button ops-retailer-secondary", "Copy code");
      copyButton.type = "button";
      copyButton.addEventListener("click", async () => {
        try {
          if (!navigator.clipboard?.writeText) throw new Error("Clipboard access is unavailable. Select and copy the code manually.");
          await navigator.clipboard.writeText(state.createdRetailerInvite.code);
          setMessage("Retailer invite code copied.");
        } catch (error) {
          showError(error, createFeedback);
        }
      });
      codeLine.append(copyButton);
      const dismissCode = node("button", "button ops-retailer-secondary", "I saved this code");
      dismissCode.type = "button";
      dismissCode.addEventListener("click", async () => {
        state.createdRetailerInvite = null;
        await renderPage();
      });
      generatedCode.append(codeLine, dismissCode);
    }

    createForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      createFeedback.classList.remove("is-error");
      createFeedback.textContent = "";
      createButton.disabled = true;
      try {
        const { data, error } = await backend.client.rpc("coconibz_admin_create_retailer_invite", {
          p_shop_id: inviteShop.value,
        });
        if (error) {
          showError(error, createFeedback);
          return;
        }
        if (typeof data !== "string" || !data) {
          showError(new Error("The invite was created, but no code was returned. Check the active codes before creating another."), createFeedback);
          return;
        }
        state.createdRetailerInvite = { code: data, shopId: inviteShop.value };
        setMessage("One-time retailer code created. Copy and share it with the retailer.");
        await renderPage();
      } catch (error) {
        showError(error, createFeedback);
      } finally {
        createButton.disabled = Boolean(state.createdRetailerInvite);
      }
    });

    const inviteBody = node("div", "ops-retailer-invite-panel");
    inviteBody.append(createForm, generatedCode);

    const existingPhone = input("tel", "+233...");
    existingPhone.pattern = "\\+[1-9][0-9]{7,14}";
    existingPhone.title = "Use international format, for example +233241234567";
    existingPhone.required = true;
    const existingShop = select(availableShopOptions());
    if (state.preferredInviteShopId) existingShop.value = state.preferredInviteShopId;
    const existingFeedback = node("p", "ops-form-message");
    const addButton = node("button", "button button-primary", "Grant retailer access");
    addButton.type = "submit";
    const existingForm = node("form", "ops-form");
    existingForm.append(
      field("Verified account phone", existingPhone),
      field("Retailer shop", existingShop),
      existingFeedback,
      addButton
    );
    existingForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      existingFeedback.classList.remove("is-error");
      existingFeedback.textContent = "";
      addButton.disabled = true;
      try {
        const { error } = await backend.client.rpc("coconibz_admin_add_retailer", {
          p_phone: existingPhone.value.trim(),
          p_shop_id: existingShop.value,
        });
        if (error) {
          showError(error, existingFeedback);
          return;
        }
        setMessage("Retailer access granted to the existing account.");
        await renderPage();
      } catch (error) {
        showError(error, existingFeedback);
      } finally {
        addButton.disabled = false;
      }
    });

    const retailerAvatarPaths = new Map(retailerProfiles.map((profile) => [profile.id, profile.avatar_path]));
    const retailerRows = retailers.map((retailer) => {
      const removeButton = node("button", "button ops-retailer-remove", "Remove access");
      removeButton.type = "button";
      removeButton.setAttribute("aria-label", `Remove retailer access for ${retailer.full_name || retailer.phone}`);
      removeButton.addEventListener("click", async () => {
        const confirmed = window.confirm(
          `Remove retailer access for ${retailer.full_name || retailer.phone}? The account will remain a customer, and the shop listing, orders, stock, and financial history will be kept.`
        );
        if (!confirmed) return;

        removeButton.disabled = true;
        try {
          const { error } = await backend.client.rpc("coconibz_admin_remove_retailer", {
            p_user_id: retailer.user_id,
          });
          if (error) {
            showError(error);
            return;
          }
          setMessage("Retailer access removed. Existing account and business records were preserved.");
          await renderPage();
        } catch (error) {
          showError(error);
        } finally {
          removeButton.disabled = false;
        }
      });
      return row([
        profileNameCell(retailer.full_name, retailerAvatarPaths.get(retailer.user_id), retailerPhotoUrls),
        retailer.phone,
        (retailer.shop_names || []).join(", "),
        time(retailer.created_at),
        removeButton,
      ]);
    });

    const inviteRows = invites.map((invite) => {
      const status = invite.used_at ? "Used" : invite.revoked_at ? "Revoked" : "Available";
      const actions = node("div", "ops-payment-actions");
      if (!invite.used_at && !invite.revoked_at) {
        const revokeButton = node("button", "button ops-retailer-remove", "Revoke");
        revokeButton.type = "button";
        revokeButton.setAttribute("aria-label", `Revoke unused code for ${shopName(invite.shop_id)}`);
        revokeButton.addEventListener("click", async () => {
          if (!window.confirm(`Revoke this unused invite code for ${shopName(invite.shop_id)}? The retailer will need a new code.`)) return;
          revokeButton.disabled = true;
          try {
            const { error } = await backend.client.rpc("coconibz_admin_revoke_retailer_invite", {
              p_invite_id: invite.id,
            });
            if (error) {
              showError(error);
              return;
            }
            setMessage("Unused retailer invite code revoked.");
            await renderPage();
          } catch (error) {
            showError(error);
          } finally {
            revokeButton.disabled = false;
          }
        });
        actions.append(revokeButton);
      }
      return row([
        shopName(invite.shop_id),
        time(invite.created_at),
        invite.used_at ? time(invite.used_at) : "—",
        status,
        actions,
      ]);
    });

    content.replaceChildren(
      card("Edit shop name", editShopForm, "The shop ID stays unchanged, so retailer assignments, inventory, orders, and finance history remain linked. The updated name is used across the site."),
      card("Create a shop", shopCreateForm, "New shops are added to the pickup list with inventory, finance tracking, and the selected wholesale rate. Create a retailer invite code below to assign the shop."),
      card("Invite a new retailer", inviteBody, "Codes are one-time, tied to the selected shop, and stored securely. They are only displayed when first created."),
      card("Add an existing account", existingForm, "Grant access to a verified customer account by phone. Additional shop assignments can be added separately."),
      card("Retailer accounts", makeTable(
        ["Name", "Phone", "Assigned shops", "Account created", "Access"],
        retailerRows,
        "No retailer accounts have been assigned."
      ), "Removing access changes the account to a customer and removes shop assignments. It does not delete the account, shop, orders, stock, or finance history."),
      card("Invite code history", makeTable(
        ["Shop", "Created", "Used", "Status", "Actions"],
        inviteRows,
        "No retailer invite codes have been created."
      ))
    );
  }

  async function renderOrders() {
    const orders = await loadRows(
      "orders",
      "id,shop_id,customer_name,customer_phone,fulfillment,delivery_area,delivery_address,status,financial_status,payment_method,subtotal,delivery_fee,total,created_at",
      (query) => query.order("created_at", { ascending: false }).limit(500)
    );
    const orderRows = orders.map((order) => {
      const status = state.profile.role === "admin" || state.profile.role === "retailer"
        ? select(["pending", "confirmed", "preparing", "ready", "completed", "cancelled"].map((item) => [item, label(item)]))
        : node("span", "ops-pill", order.status);
      status.value = order.status;
      if (status instanceof HTMLSelectElement) {
        status.addEventListener("change", async () => {
          status.disabled = true;
          const { error } = await backend.client.from("orders").update({ status: status.value }).eq("id", order.id);
          status.disabled = false;
          if (error) {
            showError(error);
            status.value = order.status;
            return;
          }
          let smsError = null;
          try {
            await invokeEdgeFunction(backend.client, "coconibz-notify-sms", {
              kind: "order_status",
              order_id: order.id,
            });
          } catch (error) {
            smsError = error;
          }
          await renderPage();
          setMessage(
            smsError
              ? `Order status updated, but its SMS notification failed: ${smsError.message}`
              : "Order status updated and the SMS request was accepted.",
            Boolean(smsError)
          );
        });
      }
      const customer = node("div");
      customer.append(node("strong", "", order.customer_name), node("small", "ops-subline", order.customer_phone));
      const fulfillment = order.fulfillment === "delivery"
        ? `${order.delivery_area || "Area not set"} · ${order.delivery_address || "Address missing"}`
        : shopName(order.shop_id);
      return row([
        time(order.created_at),
        customer,
        fulfillment,
        money(order.total),
        label(order.financial_status || "pending"),
        status,
      ]);
    });
    content.replaceChildren(
      node("p", "portal-subtitle", "Delivery locations are customer-entered addresses. Pickup stock is deducted when an order is marked completed; unassigned deliveries are not automatically deducted from a retailer."),
      card("Orders and delivery summary", makeTable(
        ["Placed", "Customer", "Shop / delivery location", "Total", "Payment", "Order status"],
        orderRows,
        "No orders have been recorded."
      ))
    );
  }

  async function renderPayments() {
    if (state.profile.role !== "admin") {
      content.replaceChildren(node("p", "portal-message is-error", "Payment records are restricted to admins."));
      return;
    }
    const [orders, payments] = await Promise.all([
      loadRows("orders", "id,shop_id,customer_name,customer_phone,total,financial_status,created_at", (query) => query.order("created_at", { ascending: false }).limit(100)),
      loadRows("payments", "id,order_id,method,status,amount,provider,provider_reference,created_at", (query) => query.order("created_at", { ascending: false }).limit(100)),
    ]);
    const orderSelect = select(orders.map((order) => [
      order.id,
      `#${order.id.slice(0, 8)} · ${order.customer_name} · ${money(order.total)} · ${label(order.financial_status)}`,
    ]));
    const method = select([["cash", "Cash"], ["mobile_money", "Mobile Money"], ["other", "Other"]]);
    const status = select([["pending", "Pending"], ["paid", "Paid"], ["failed", "Failed"], ["refunded", "Refunded"]]);
    const form = node("form", "ops-form");
    const feedback = node("p", "ops-form-message");
    const save = node("button", "button button-primary", "Record payment status");
    save.type = "submit";
    save.disabled = orders.length === 0;
    if (!orders.length) feedback.textContent = "There are no orders to record a payment for.";
    form.append(field("Order", orderSelect), field("Method", method), field("Status", status), feedback, save);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      save.disabled = true;
      const { error } = await backend.client.rpc("coconibz_record_order_payment", {
        p_order_id: orderSelect.value,
        p_method: method.value,
        p_status: status.value,
      });
      save.disabled = false;
      if (error) {
        showError(error, feedback);
        return;
      }
      let smsError = null;
      try {
        await invokeEdgeFunction(backend.client, "coconibz-notify-sms", {
          kind: "payment_update",
          order_id: orderSelect.value,
        });
      } catch (error) {
        smsError = error;
      }
      await renderPage();
      setMessage(
        smsError
          ? `Payment status recorded, but its SMS notification failed: ${smsError.message}`
          : "Payment status recorded and the SMS request was accepted.",
        Boolean(smsError)
      );
    });
    const orderMap = new Map(orders.map((order) => [order.id, order]));
    const rows = payments.map((payment) => {
      const order = orderMap.get(payment.order_id);
      return row([
        time(payment.created_at),
        order ? `#${order.id.slice(0, 8)} · ${order.customer_name}` : `#${payment.order_id.slice(0, 8)}`,
        money(payment.amount),
        label(payment.method),
        label(payment.status),
        payment.provider_reference,
      ]);
    });
    content.replaceChildren(
      card("Record a payment status", form, "Manual recording only. This does not verify a Mobile Money transaction or connect a payment provider."),
      card("Payment history", makeTable(["Recorded", "Order", "Amount", "Method", "Status", "Provider reference"], rows, "No payment records have been entered."))
    );
  }

  async function renderCustomers() {
    if (state.profile.role !== "admin") {
      content.replaceChildren(node("p", "portal-message is-error", "Customer account deletion is restricted to admins."));
      return;
    }

    const [profiles, orders] = await Promise.all([
      loadRows("profiles", "id,full_name,phone,role,avatar_path,created_at", (query) =>
        query.in("role", ["customer", "retailer"]).order("created_at", { ascending: false }).limit(1000)),
      loadRows("orders", "customer_id,customer_name,customer_phone,total,created_at,status,financial_status,fulfillment,delivery_area,delivery_address", (query) =>
        query.order("created_at", { ascending: false }).limit(1000)),
    ]);
    const grouped = new Map(profiles.map((profile) => [profile.id, {
      id: profile.id,
      role: profile.role,
      avatarPath: profile.avatar_path,
      name: profile.full_name,
      phone: profile.phone,
      orders: 0,
      value: 0,
      latest: null,
      locations: new Set(),
    }]));
    orders.forEach((order) => {
      let customer = grouped.get(order.customer_id);
      if (!customer) {
        customer = {
          id: order.customer_id,
          role: null,
          avatarPath: null,
          name: order.customer_name || "Deleted customer",
          phone: order.customer_phone || "",
          orders: 0,
          value: 0,
          latest: null,
          locations: new Set(),
        };
        grouped.set(order.customer_id, customer);
      }
      if (!customer.name) {
        customer.name = order.customer_name;
      }
      customer.orders += 1;
      customer.value += Number(order.total);
      if (!customer.latest || order.created_at > customer.latest) customer.latest = order.created_at;
      if (order.customer_id && order.fulfillment === "delivery" && order.delivery_address) {
        customer.locations.add(order.delivery_address);
      }
    });
    const customerPhotoUrls = await signedProfilePhotos(profiles);
    const rows = [...grouped.values()].map((customer) => {
      const actions = node("div", "ops-payment-actions");
      if (customer.role === "customer") {
        const deleteButton = node("button", "button ops-retailer-remove", "Delete account");
        deleteButton.type = "button";
        deleteButton.addEventListener("click", async () => {
          if (!window.confirm(
            `Permanently delete ${customer.name || "this customer"} (${customer.phone})? Their login and profile will be removed, their phone will be free for a new signup, and profile photos and feedback will be deleted. Existing order totals and items will remain, with the customer's name, phone, and full delivery address anonymized. Any active orders must be completed or cancelled first. This cannot be undone.`
          )) return;

          deleteButton.disabled = true;
          try {
            const data = await invokeEdgeFunction(
              backend.client,
              "coconibz-admin-delete-customer",
              { user_id: customer.id }
            );
            if (!data?.deleted) throw new Error("The customer account was not deleted.");
            await renderPage();
            setMessage(
              `Customer account deleted. ${data.anonymized_order_count} previous order${data.anonymized_order_count === 1 ? " was" : "s were"} anonymized; the phone number is available for a new signup.`
            );
          } catch (error) {
            showError(error);
            deleteButton.disabled = false;
          }
        });
        actions.append(deleteButton);
      } else {
        actions.textContent = "—";
      }
      return row([
        profileNameCell(customer.name, customer.avatarPath, customerPhotoUrls),
        customer.phone,
        customer.orders,
        money(customer.value),
        [...customer.locations].join("; "),
        time(customer.latest),
        actions,
      ]);
    });
    content.replaceChildren(
      node("p", "portal-subtitle", "Customer accounts and their orders from the 1,000 most recent orders. Deleting a customer removes their login, photo, and feedback while preserving anonymized order totals and items."),
      card("Customer order history", makeTable(
        ["Customer", "Phone", "Orders in loaded history", "Value in loaded history", "Delivery addresses", "Most recent order", "Actions"],
        rows,
        "Customer history appears after orders are placed."
      ))
    );
  }

  async function renderFeedback() {
    const shop = select(availableShopOptions());
    const customer = input("text", "Optional customer name");
    const phone = input("tel", "Optional phone");
    const rating = select([["", "No rating"], ["1", "1 / 5"], ["2", "2 / 5"], ["3", "3 / 5"], ["4", "4 / 5"], ["5", "5 / 5"]]);
    const source = select([["website", "Website"], ["whatsapp", "WhatsApp"], ["phone", "Phone"], ["in_person", "In person"], ["other", "Other"]]);
    const comment = node("textarea");
    comment.required = true;
    comment.rows = 3;
    comment.placeholder = "Customer comment or review";
    const form = node("form", "ops-form");
    const feedback = node("p", "ops-form-message");
    const save = node("button", "button button-primary", "Save feedback");
    save.type = "submit";
    form.append(field("Retailer / shop", shop), field("Customer", customer), field("Phone", phone), field("Rating", rating), field("Received via", source), field("Comment", comment), feedback, save);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      save.disabled = true;
      const { error } = await backend.client.from("customer_feedback").insert({
        shop_id: shop.value || null,
        customer_name: customer.value.trim() || null,
        customer_phone: phone.value.trim() || null,
        rating: rating.value ? Number(rating.value) : null,
        source: source.value,
        comment: comment.value.trim(),
        recorded_by: state.user.id,
      });
      save.disabled = false;
      if (error) {
        showError(error, feedback);
        return;
      }
      setMessage("Customer feedback saved.");
      await renderPage();
    });
    const entries = await loadRows("customer_feedback", "id,shop_id,customer_name,customer_phone,rating,comment,source,created_at", (query) =>
      query.order("created_at", { ascending: false }).limit(100));
    const rows = entries.map((item) => row([
      time(item.created_at),
      shopName(item.shop_id),
      [item.customer_name, item.customer_phone].filter(Boolean).join(" · "),
      item.rating ? `${item.rating} / 5` : "—",
      item.comment,
      label(item.source),
    ]));
    content.replaceChildren(
      card("Record customer feedback", form, "Feedback is recorded by an authorized admin or retailer. A public customer review form is not enabled yet."),
      card("Recent comments", makeTable(["Received", "Shop", "Customer", "Rating", "Comment", "Source"], rows, "No comments have been recorded."))
    );
  }

  async function renderMarketing() {
    if (state.profile.role !== "admin") {
      content.replaceChildren(node("p", "portal-message is-error", "Marketing content is restricted to admins."));
      return;
    }

    const mediaExtensions = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "video/mp4": "mp4",
      "video/webm": "webm",
      "video/quicktime": "mov"
    };
    async function uploadMarketingImage(file, folder) {
      if (!file || !mediaExtensions[file.type]) {
        throw new Error("Choose a JPG, PNG, WebP image, or MP4, WebM, QuickTime video.");
      }
      if (file.size > 10 * 1024 * 1024) throw new Error("Media files must be 10 MB or smaller.");
      const path = `${folder}/${crypto.randomUUID()}.${mediaExtensions[file.type]}`;
      const { error } = await backend.client.storage
        .from("site-marketing")
        .upload(path, file, { cacheControl: "31536000", contentType: file.type, upsert: false });
      if (error) throw error;
      return path;
    }

    function marketingImageUrl(path) {
      return backend.client.storage.from("site-marketing").getPublicUrl(path).data.publicUrl;
    }

    function newMarketingImage(path, alt) {
      const image = node("img", "ops-marketing-thumb");
      image.src = marketingImageUrl(path);
      image.alt = alt;
      image.loading = "lazy";
      return image;
    }

    async function changeMarketingStatus(table, item, button) {
      button.disabled = true;
      try {
        const { error } = await backend.client.from(table)
          .update({ is_active: !item.is_active })
          .eq("id", item.id);
        if (error) throw error;
        setMessage(item.is_active ? "Homepage content paused." : "Homepage content published.");
        await renderPage();
      } catch (error) {
        showError(error);
      } finally {
        button.disabled = false;
      }
    }

    async function deleteMarketingItem(table, item, button) {
      if (!window.confirm("Remove this item from the site?")) return;
      button.disabled = true;
      try {
        const { error: rowError } = await backend.client.from(table).delete().eq("id", item.id);
        if (rowError) throw rowError;
        const { error: fileError } = await backend.client.storage.from("site-marketing").remove([item.object_path]);
        if (fileError) {
          setMessage(`The content record was removed, but its image could not be deleted: ${fileError.message}`, true);
          await renderPage();
          return;
        }
        setMessage("Homepage content removed.");
        await renderPage();
      } catch (error) {
        showError(error);
      } finally {
        button.disabled = false;
      }
    }

    const galleryTitle = input("text", "Optional caption");
    galleryTitle.maxLength = 120;
    const galleryAlt = input("text", "Describe the image or video");
    galleryAlt.maxLength = 200;
    galleryAlt.required = true;
    const galleryFile = input("file");
    galleryFile.accept = "image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime";
    galleryFile.required = true;
    const galleryMediaType = select([
      ["image", "Image (JPG, PNG, WebP)"],
      ["video", "Video (MP4, WebM, QuickTime)"]
    ]);
    const galleryConsent = input("checkbox");
    galleryConsent.required = true;
    const galleryFeedback = node("p", "ops-form-message");
    const galleryButton = node("button", "button button-primary", "Add to gallery");
    galleryButton.type = "submit";
    const galleryForm = node("form", "ops-form");
    galleryForm.append(
      field("Caption (optional)", galleryTitle),
      field("Accessible description", galleryAlt),
      field("Media type", galleryMediaType),
      field("Image or Video (JPG, PNG, WebP, MP4, WebM; up to 10 MB)", galleryFile),
      field("I have permission to publish any identifiable people in this content", galleryConsent),
      galleryFeedback,
      galleryButton
    );
    galleryForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      galleryFeedback.classList.remove("is-error");
      galleryFeedback.textContent = "";
      galleryButton.disabled = true;
      let uploadedPath = null;
      try {
        if (!galleryConsent.checked) throw new Error("Confirm that you have permission to publish identifiable people.");
        uploadedPath = await uploadMarketingImage(galleryFile.files[0], "gallery");
        const { error } = await backend.client.from("coconibz_gallery_images").insert({
          title: galleryTitle.value.trim(),
          alt_text: galleryAlt.value.trim(),
          object_path: uploadedPath,
          media_type: galleryMediaType.value,
        });
        if (error) {
          const { error: cleanupError } = await backend.client.storage.from("site-marketing").remove([uploadedPath]);
          if (cleanupError) {
            throw new Error(`Could not save gallery details: ${error.message}. Uploaded content cleanup also failed: ${cleanupError.message}`);
          }
          throw error;
        }
        setMessage("Gallery content published. It will rotate on the homepage.");
        await renderPage();
      } catch (error) {
        showError(error, galleryFeedback);
      } finally {
        galleryButton.disabled = false;
      }
    });

    const promotionTitle = input("text", "Promotion headline");
    promotionTitle.maxLength = 120;
    promotionTitle.required = true;
    const promotionDescription = node("textarea");
    promotionDescription.rows = 3;
    promotionDescription.maxLength = 1000;
    promotionDescription.placeholder = "Describe the product or offer";
    const promotionFile = input("file");
    promotionFile.accept = "image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime";
    promotionFile.required = true;
    const promotionMediaType = select([
      ["image", "Image (JPG, PNG, WebP)"],
      ["video", "Video (MP4, WebM, QuickTime)"]
    ]);
    const promotionTarget = input("text", "#flavors or https://...");
    promotionTarget.maxLength = 500;
    const promotionActive = input("checkbox");
    promotionActive.checked = true;
    const promotionFeedback = node("p", "ops-form-message");
    const promotionButton = node("button", "button button-primary", "Publish promotion");
    promotionButton.type = "submit";
    const promotionForm = node("form", "ops-form");
    promotionForm.append(
      field("Headline", promotionTitle),
      field("Description", promotionDescription),
      field("Media type", promotionMediaType),
      field("Image or Video (JPG, PNG, WebP, MP4, WebM; up to 10 MB)", promotionFile),
      field("Link (optional; HTTPS or an on-site path)", promotionTarget),
      field("Show on the homepage", promotionActive),
      promotionFeedback,
      promotionButton
    );
    promotionForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      promotionFeedback.classList.remove("is-error");
      promotionFeedback.textContent = "";
      promotionButton.disabled = true;
      let uploadedPath = null;
      try {
        const target = promotionTarget.value.trim() || null;
        if (target?.startsWith("//")) throw new Error("Use a full HTTPS URL or a path on this site.");
        if (target && !target.startsWith("#") && !target.startsWith("/")) {
          const parsedTarget = new URL(target);
          if (parsedTarget.protocol !== "https:") throw new Error("Promotion links must use HTTPS.");
        }
        uploadedPath = await uploadMarketingImage(promotionFile.files[0], "promotions");
        const { error } = await backend.client.from("coconibz_promotions").insert({
          title: promotionTitle.value.trim(),
          description: promotionDescription.value.trim(),
          object_path: uploadedPath,
          target_url: target,
          media_type: promotionMediaType.value,
          is_active: promotionActive.checked,
        });
        if (error) {
          const { error: cleanupError } = await backend.client.storage.from("site-marketing").remove([uploadedPath]);
          if (cleanupError) {
            throw new Error(`Could not save promotion details: ${error.message}. Uploaded content cleanup also failed: ${cleanupError.message}`);
          }
          throw error;
        }
        setMessage(promotionActive.checked ? "Promotion published on the homepage." : "Promotion saved as paused.");
        await renderPage();
      } catch (error) {
        showError(error, promotionFeedback);
      } finally {
        promotionButton.disabled = false;
      }
    });

    const [galleryImages, promotions, smsSubscriberResult] = await Promise.all([
      loadRows("coconibz_gallery_images", "id,title,alt_text,object_path,is_active,created_at", (query) =>
        query.order("created_at", { ascending: false })),
      loadRows("coconibz_promotions", "id,title,description,object_path,target_url,is_active,created_at", (query) =>
        query.order("created_at", { ascending: false })),
      backend.client.from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("role", "customer")
        .eq("sms_marketing_opt_in", true),
    ]);
    if (smsSubscriberResult.error) throw smsSubscriberResult.error;
    if (smsSubscriberResult.count === null) throw new Error("Could not count customers who opted in to promotional SMS.");

    function marketingRows(items, table, titleColumn, descriptionColumn) {
      return items.map((item) => {
        const statusButton = node("button", "button ops-retailer-secondary", item.is_active ? "Pause" : "Publish");
        statusButton.type = "button";
        statusButton.addEventListener("click", () => changeMarketingStatus(table, item, statusButton));
        const deleteButton = node("button", "button ops-retailer-remove", "Delete");
        deleteButton.type = "button";
        deleteButton.addEventListener("click", () => deleteMarketingItem(table, item, deleteButton));
        const actions = node("div", "ops-payment-actions");
        actions.append(statusButton, deleteButton);
        return row([
          newMarketingImage(item.object_path, item.alt_text || item[titleColumn]),
          item[titleColumn],
          descriptionColumn ? item[descriptionColumn] : item.alt_text,
          item.is_active ? "Published" : "Paused",
          time(item.created_at),
          actions,
        ]);
      });
    }

    const manualSmsPhone = input("tel", "+233...");
    manualSmsPhone.required = true;
    const manualSmsMessage = node("textarea");
    manualSmsMessage.rows = 4;
    manualSmsMessage.maxLength = 1000;
    manualSmsMessage.required = true;
    manualSmsMessage.placeholder = "Write a message of up to 1,000 characters";
    const manualSmsFeedback = node("p", "ops-form-message");
    const manualSmsButton = node("button", "button button-primary", "Send SMS");
    manualSmsButton.type = "submit";
    const manualSmsForm = node("form", "ops-form");
    manualSmsForm.append(
      field("Recipient phone number", manualSmsPhone),
      field("Message", manualSmsMessage),
      manualSmsFeedback,
      manualSmsButton
    );
    manualSmsForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      manualSmsFeedback.classList.remove("is-error");
      manualSmsFeedback.textContent = "";
      manualSmsButton.disabled = true;
      try {
        const data = await invokeEdgeFunction(backend.client, "coconibz-admin-sms", {
          kind: "manual",
          phone: manualSmsPhone.value,
          message: manualSmsMessage.value.trim(),
        });
        if (!data?.sent) throw new Error("NotifyGH did not confirm the SMS request.");
        await renderPage();
        setMessage("Manual SMS accepted by NotifyGH.");
      } catch (error) {
        showError(error, manualSmsFeedback);
      } finally {
        manualSmsButton.disabled = false;
      }
    });

    const promotionSmsMessage = node("textarea");
    promotionSmsMessage.rows = 4;
    promotionSmsMessage.maxLength = 1000;
    promotionSmsMessage.required = true;
    promotionSmsMessage.placeholder = "Write a promotional message of up to 1,000 characters";
    const promotionSmsFeedback = node("p", "ops-form-message");
    const promotionSmsButton = node("button", "button button-primary", "Send to opted-in customers");
    promotionSmsButton.type = "submit";
    const promotionSmsForm = node("form", "ops-form");
    promotionSmsForm.append(
      field("Promotional SMS", promotionSmsMessage),
      node("p", "portal-subtitle", `${smsSubscriberResult.count} customer${smsSubscriberResult.count === 1 ? "" : "s"} opted in. Only customers who enabled SMS promotions in their account will receive this message.`),
      promotionSmsFeedback,
      promotionSmsButton
    );
    promotionSmsForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      promotionSmsFeedback.classList.remove("is-error");
      promotionSmsFeedback.textContent = "";
      if (!smsSubscriberResult.count) {
        showError(new Error("No customers have opted in to promotional SMS."), promotionSmsFeedback);
        return;
      }
      if (!window.confirm(`Send this promotion to ${smsSubscriberResult.count} opted-in customer(s)?`)) return;
      promotionSmsButton.disabled = true;
      try {
        const data = await invokeEdgeFunction(backend.client, "coconibz-admin-sms", {
          kind: "promotion",
          message: promotionSmsMessage.value.trim(),
        });
        if (!data?.sent) throw new Error("NotifyGH did not confirm the promotional SMS request.");
        await renderPage();
        setMessage(
          data.failedCount
            ? `Promotional SMS accepted for ${data.recipientCount} recipients; ${data.failedCount} delivery${data.failedCount === 1 ? "" : "ies"} failed.`
            : `Promotional SMS accepted for ${data.recipientCount} opted-in customers.`,
          Boolean(data.failedCount)
        );
      } catch (error) {
        showError(error, promotionSmsFeedback);
      } finally {
        promotionSmsButton.disabled = false;
      }
    });

    content.replaceChildren(
      node("p", "portal-subtitle", "Manage homepage promotions and gallery images here. Public images rotate only while published; uploaded client photos require permission."),
      card("Add to the homepage gallery", galleryForm, "One randomly chosen image is shown at a time and changes every 20 seconds."),
      card("Gallery images", makeTable(
        ["Image", "Caption", "Description", "Status", "Added", "Actions"],
        marketingRows(galleryImages, "coconibz_gallery_images", "title", null),
        "No gallery images have been added."
      )),
      card("Create a product promotion", promotionForm, "Promotions are displayed on the homepage; this does not buy or run ads on external platforms."),
      card("Product promotions", makeTable(
        ["Image", "Headline", "Description", "Status", "Added", "Actions"],
        marketingRows(promotions, "coconibz_promotions", "title", "description"),
        "No homepage promotions have been created."
      )),
      card("Send a manual SMS", manualSmsForm, "Send one message to a specific number. Promotional content should only be sent to customers who have opted in."),
      card("Send a promotion by SMS", promotionSmsForm, "Promotional SMS are limited to customers who explicitly opt in from Account & security.")
    );
  }

  async function renderAudit() {
    if (state.profile.role !== "admin") {
      content.replaceChildren(node("p", "portal-message is-error", "Audit details are restricted to admins."));
      return;
    }
    const entries = await loadRows("coconibz_audit_logs", "id,table_name,record_id,action,old_data,new_data,actor_id,occurred_at", (query) =>
      query.order("occurred_at", { ascending: false }).limit(100));
    const rows = entries.map((entry) => {
      const details = node("details", "ops-audit-details");
      details.append(
        node("summary", "", "View change"),
        node("pre", "", JSON.stringify({ before: entry.old_data, after: entry.new_data }, null, 2))
      );
      return row([
        time(entry.occurred_at),
        entry.action,
        entry.table_name,
        entry.record_id,
        entry.actor_id || "System",
        details,
      ]);
    });
    content.replaceChildren(
      node("p", "portal-subtitle", "Append-only log of order, stock, sale, product, payment, feedback, and retailer-access changes. Before/after snapshots may include customer details."),
      card("Audit history", makeTable(["Time", "Action", "Area", "Record", "Actor", "Details"], rows, "No operations have been recorded."))
    );
  }

  function renderTabs() {
    const pages = state.profile.role === "admin"
      ? ["overview", "inventory", "sales", "orders", "payments", "finance", "retailers", "customers", "marketing", "feedback", "audit"]
      : ["overview", "inventory", "sales", "orders", "finance", "feedback"];
    tabs.replaceChildren();
    pages.forEach((page) => {
      const button = node("button", page === state.page ? "ops-tab is-active" : "ops-tab", pageNames[page]);
      button.type = "button";
      button.addEventListener("click", () => {
        state.page = page;
        renderTabs();
        renderPage();
      });
      tabs.append(button);
    });
  }

  async function initialize() {
    if (!backend?.configured) {
      setMessage("The portal is not connected. Complete the Supabase setup before using operations.", true);
      return;
    }
    const { data, error } = await backend.client.auth.getSession();
    if (error) {
      setMessage(`Could not check your sign-in: ${error.message}`, true);
      return;
    }
    if (!data.session) {
      setMessage("Sign in to your COCONIBZ account first, then open the operations portal.", true);
      return;
    }
    state.user = data.session.user;
    const { data: profile, error: profileError } = await backend.client
      .from("profiles")
      .select("id,full_name,role")
      .eq("id", state.user.id)
      .single();
    if (profileError) {
      setMessage(`Could not verify your account: ${profileError.message}`, true);
      return;
    }
    if (!["admin", "retailer"].includes(profile.role)) {
      setMessage("This account does not have operations access.", true);
      return;
    }
    state.profile = profile;
    const { data: shopRows, error: shopError } = await backend.client.from("shops").select("id,name").order("name");
    if (shopError) {
      setMessage(`Could not load shops: ${shopError.message}`, true);
      return;
    }
    if (profile.role === "admin") {
      state.shops = shopRows;
    } else {
      const { data: assignments, error: assignmentError } = await backend.client
        .from("retailer_shops")
        .select("shop_id")
        .eq("user_id", state.user.id);
      if (assignmentError) {
        setMessage(`Could not load your shop assignments: ${assignmentError.message}`, true);
        return;
      }
      const shopIds = new Set(assignments.map((item) => item.shop_id));
      state.shops = shopRows.filter((shop) => shopIds.has(shop.id));
      if (!state.shops.length) {
        setMessage("Your account is not assigned to a shop yet. Contact the COCONIBZ admin.", true);
        return;
      }
    }
    const shopText = profile.role === "admin"
      ? "Admin access · all shops"
      : `Retailer access · ${state.shops.map((shop) => shop.name).join(", ")}`;
    document.querySelector("#ops-role-note").textContent = `Welcome, ${profile.full_name || profile.role}. ${shopText}.`;
    dashboard.hidden = false;
    renderTabs();
    await renderPage();
    state.channel = backend.client
      .channel("coconibz-operations-updates")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => renderPage())
      .on("postgres_changes", { event: "*", schema: "public", table: "shop_inventory" }, () => renderPage())
      .on("postgres_changes", { event: "*", schema: "public", table: "retailer_sales" }, () => renderPage())
      .on("postgres_changes", { event: "*", schema: "public", table: "payments" }, () => renderPage())
      .on("postgres_changes", { event: "*", schema: "public", table: "retailer_payments" }, () => renderPage())
      .on("postgres_changes", { event: "*", schema: "public", table: "customer_feedback" }, () => renderPage())
      .on("postgres_changes", { event: "*", schema: "public", table: "shops" }, () => refreshShopNames())
      .subscribe((status) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setMessage("Live updates are disconnected. Refresh to reconnect.", true);
        }
      });
  }

  document.querySelector("#ops-logout").addEventListener("click", async () => {
    if (!backend?.configured) return;
    const { error } = await backend.client.auth.signOut();
    if (error) {
      showError(error);
      return;
    }
    if (state.channel) await backend.client.removeChannel(state.channel);
    window.location.href = "account.html";
  });

  const menuToggle = document.querySelector(".menu-toggle");
  const navMenu = document.querySelector("#primary-menu");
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
  document.querySelector("#current-year").textContent = String(new Date().getFullYear());

  initialize().catch((error) => {
    setMessage(`Could not load operations: ${error.message}`, true);
  });
})();
