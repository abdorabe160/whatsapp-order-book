"use strict";
/* دفتر طلبات واتساب — كل البيانات على جهاز صاحب المحل (localStorage) */

const LS_ORDERS = "wob_orders_v1";
const LS_SETTINGS = "wob_settings_v1";

const STATUS = {
  new:       { label: "🆕 جديد",    next: "confirmed" },
  confirmed: { label: "✅ مؤكد",    next: "shipped" },
  shipped:   { label: "🚚 اتشحن",   next: "delivered" },
  delivered: { label: "📦 اتسلّم",  next: null },
  returned:  { label: "↩️ مرتجع",   next: null },
};

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

let orders = load(LS_ORDERS, []);
let settings = load(LS_SETTINGS, { shopName: "", shopPhone: "" });
let statusFilter = "all";

function load(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; }
  catch { return fallback; }
}
function save() {
  localStorage.setItem(LS_ORDERS, JSON.stringify(orders));
  localStorage.setItem(LS_SETTINGS, JSON.stringify(settings));
}
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function money(n) { return (Number(n) || 0).toLocaleString("ar-EG"); }
function codOf(o) { return (Number(o.subtotal) || 0) + (Number(o.delivery) || 0); }

/* رقم مصري/عربي → صيغة دولية لواتساب */
function waNumber(phone) {
  let d = String(phone || "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0")) d = "20" + d.slice(1);        // 01x → 201x
  else if (/^1[0125]\d{8}$/.test(d)) d = "20" + d;     // 1x من غير صفر
  return d;
}
function validPhone(phone) { return waNumber(phone).length >= 11; }

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg; t.hidden = false;
  clearTimeout(t._h); t._h = setTimeout(() => (t.hidden = true), 2600);
}

/* ---------- رسائل واتساب ---------- */
function confirmMessage(o) {
  const shop = settings.shopName || "محلنا";
  return [
    `أهلًا ${o.name} 👋 معاك ${shop}.`,
    `بنأكد طلبك قبل الشحن:`,
    `🧾 المنتجات: ${o.items}`,
    `📍 العنوان: ${o.address}${o.landmark ? " (" + o.landmark + ")" : ""}`,
    `💵 الإجمالي عند الاستلام: ${money(codOf(o))} ج.م (منتجات ${money(o.subtotal)} + شحن ${money(o.delivery)})`,
    `لو البيانات صح رد علينا بـ"تمام" وهنشحن على طول ✅`,
    `لو فيه تعديل في العنوان أو الطلب قولهولنا دلوقتي.`,
  ].join("\n");
}
function waLink(phone, text) {
  return `https://wa.me/${waNumber(phone)}?text=${encodeURIComponent(text)}`;
}

/* ---------- العرض ---------- */
function isToday(ts) {
  const d = new Date(ts), n = new Date();
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
}
function fmtTime(ts) {
  return new Date(ts).toLocaleString("ar-EG", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

function renderStats() {
  const today = orders.filter(o => isToday(o.createdAt));
  $("#statTodayOrders").textContent = today.length.toLocaleString("ar-EG");
  $("#statToCollect").textContent = money(
    orders.filter(o => ["confirmed", "shipped"].includes(o.status))
          .reduce((s, o) => s + codOf(o), 0));
  $("#statDelivered").textContent = money(
    today.filter(o => o.status === "delivered").reduce((s, o) => s + codOf(o), 0));
  $("#statReturned").textContent =
    today.filter(o => o.status === "returned").length.toLocaleString("ar-EG");
}

function visibleOrders() {
  const q = $("#searchInput").value.trim().toLowerCase();
  const dateF = $("#dateFilter").value;
  const weekAgo = Date.now() - 7 * 864e5;
  return orders
    .filter(o => statusFilter === "all" || o.status === statusFilter)
    .filter(o => dateF === "all" || (dateF === "today" ? isToday(o.createdAt) : o.createdAt >= weekAgo))
    .filter(o => !q || [o.name, o.phone, o.address, o.items].join(" ").toLowerCase().includes(q))
    .sort((a, b) => b.createdAt - a.createdAt);
}

function render() {
  renderStats();
  const list = visibleOrders();
  $("#emptyState").hidden = list.length > 0;
  $("#ordersList").innerHTML = list.map(o => `
    <article class="card order-card" data-status="${o.status}" data-id="${o.id}">
      <div class="order-head">
        <div>
          <span class="order-name">${esc(o.name)}</span>
          ${o.demo ? '<span class="demo-tag">تجريبي</span>' : ""}
          <div class="order-time">${fmtTime(o.createdAt)}</div>
        </div>
        <span class="status-badge">${STATUS[o.status].label}</span>
      </div>
      <div class="order-meta">
        <div>📱 <a href="tel:${esc(o.phone)}">${esc(o.phone)}</a></div>
        <div>📍 ${esc(o.address)}${o.landmark ? " — " + esc(o.landmark) : ""}</div>
        ${o.notes ? `<div>📝 ${esc(o.notes)}</div>` : ""}
      </div>
      <div class="order-items">${esc(o.items)}</div>
      <div class="order-money">
        <span>منتجات: <b>${money(o.subtotal)} ج.م</b></span>
        <span>شحن: <b>${money(o.delivery)} ج.م</b></span>
        <span>تحصيل: <b>${money(codOf(o))} ج.م</b></span>
      </div>
      <div class="order-actions">
        <select class="status-select" aria-label="حالة الطلب">
          ${Object.entries(STATUS).map(([k, v]) =>
            `<option value="${k}" ${k === o.status ? "selected" : ""}>${v.label}</option>`).join("")}
        </select>
        <a class="btn primary" target="_blank" rel="noopener"
           href="${waLink(o.phone, confirmMessage(o))}">💬 تأكيد واتساب</a>
      </div>
      <div class="order-actions">
        <button class="btn outline edit-btn">✏️ تعديل</button>
        <button class="btn outline copy-btn">📋 نسخ الملخص</button>
        <button class="btn danger delete-btn">🗑️ حذف</button>
      </div>
    </article>`).join("");
}

function orderSummary(o) {
  return [
    `طلب: ${o.name} — ${o.phone}`,
    `العنوان: ${o.address}${o.landmark ? " (" + o.landmark + ")" : ""}`,
    `المنتجات: ${o.items}`,
    `التحصيل عند الاستلام: ${money(codOf(o))} ج.م`,
    `الحالة: ${STATUS[o.status].label}`,
  ].join("\n");
}

/* ---------- أحداث قائمة الطلبات ---------- */
$("#ordersList").addEventListener("change", e => {
  if (!e.target.classList.contains("status-select")) return;
  const id = e.target.closest(".order-card").dataset.id;
  const o = orders.find(x => x.id === id);
  if (o) { o.status = e.target.value; save(); render(); toast("اتحدثت حالة الطلب ✅"); }
});
$("#ordersList").addEventListener("click", async e => {
  const card = e.target.closest(".order-card");
  if (!card) return;
  const o = orders.find(x => x.id === card.dataset.id);
  if (!o) return;
  if (e.target.closest(".edit-btn")) openOrderModal(o);
  else if (e.target.closest(".delete-btn")) {
    if (confirm(`حذف طلب ${o.name} نهائيًا؟`)) {
      orders = orders.filter(x => x.id !== o.id); save(); render(); toast("اتحذف الطلب");
    }
  } else if (e.target.closest(".copy-btn")) {
    try { await navigator.clipboard.writeText(orderSummary(o)); toast("اتنسخ ملخص الطلب 📋"); }
    catch { toast("النسخ مش متاح في المتصفح ده"); }
  }
});
$("#searchInput").addEventListener("input", render);
$("#dateFilter").addEventListener("change", render);
$("#statusChips").addEventListener("click", e => {
  const chip = e.target.closest(".chip"); if (!chip) return;
  $$("#statusChips .chip").forEach(c => c.classList.toggle("active", c === chip));
  statusFilter = chip.dataset.status; render();
});

/* ---------- نموذج الطلب (إضافة/تعديل) ---------- */
const orderModal = $("#orderModal"), orderForm = $("#orderForm");
function openOrderModal(o = null) {
  orderForm.reset();
  $("#orderError").hidden = true;
  $("#orderModalTitle").textContent = o ? "تعديل طلب" : "طلب جديد";
  if (o) for (const [k, v] of Object.entries(o))
    if (orderForm.elements[k]) orderForm.elements[k].value = v;
  updateCod();
  orderModal.hidden = false;
  orderForm.elements.name.focus();
}
function updateCod() {
  orderForm.elements.cod.value =
    (Number(orderForm.elements.subtotal.value) || 0) +
    (Number(orderForm.elements.delivery.value) || 0);
}
orderForm.addEventListener("input", updateCod);
$("#newOrderBtn").addEventListener("click", () => openOrderModal());

orderForm.addEventListener("submit", e => {
  e.preventDefault();
  const f = orderForm.elements;
  const data = {
    name: f.name.value.trim(), phone: f.phone.value.trim(),
    address: f.address.value.trim(), landmark: f.landmark.value.trim(),
    items: f.items.value.trim(), notes: f.notes.value.trim(),
    subtotal: Number(f.subtotal.value) || 0,
    delivery: Number(f.delivery.value) || 0,
    status: f.status.value,
  };
  const err = $("#orderError");
  if (!data.name || !data.address || !data.items)
    return showErr(err, "املأ الاسم والعنوان والمنتجات.");
  if (!validPhone(data.phone))
    return showErr(err, "رقم الموبايل مش مظبوط، اكتبه بصيغة 01xxxxxxxxx.");
  if (data.subtotal <= 0)
    return showErr(err, "اكتب قيمة المنتجات.");

  if (f.id.value) {
    const o = orders.find(x => x.id === f.id.value);
    if (o) Object.assign(o, data);
    toast("اتحفظ تعديل الطلب ✅");
  } else {
    orders.push({ id: uid(), createdAt: Date.now(), ...data });
    toast("اتضاف الطلب 🧾 أكّده واتساب قبل الشحن");
  }
  save(); render(); orderModal.hidden = true;
});
function showErr(el, msg) { el.textContent = msg; el.hidden = false; }

/* ---------- الإعدادات والبيانات التجريبية ---------- */
const settingsModal = $("#settingsModal"), settingsForm = $("#settingsForm");
function applySettings() {
  $("#shopNameTitle").textContent = settings.shopName || "دفتر طلبات واتساب";
  $("#customerShopName").textContent = settings.shopName
    ? `اطلب من ${settings.shopName}` : "اطلب دلوقتي";
}
$("#settingsBtn").addEventListener("click", () => {
  settingsForm.elements.shopName.value = settings.shopName;
  settingsForm.elements.shopPhone.value = settings.shopPhone;
  settingsModal.hidden = false;
});
settingsForm.addEventListener("submit", e => {
  e.preventDefault();
  settings.shopName = settingsForm.elements.shopName.value.trim();
  settings.shopPhone = settingsForm.elements.shopPhone.value.trim();
  save(); applySettings(); settingsModal.hidden = true; toast("اتحفظت الإعدادات ✅");
});
$$("[data-close]").forEach(b => b.addEventListener("click", () =>
  b.closest(".modal").hidden = true));
$$(".modal").forEach(m => m.addEventListener("click", e => {
  if (e.target === m) m.hidden = true;
}));

function demoOrders() {
  const now = Date.now(), h = 36e5;
  const base = [
    ["سارة محمود", "01012345678", "الإسكندرية، سموحة، شارع فوزي معاذ، عمارة ١٢ شقة ٥", "جنب نادي سموحة",
     "فستان صيفي أزرق — مقاس M — قطعة", 650, 60, "new", 1],
    ["محمود علي", "01123456789", "القاهرة، مدينة نصر، شارع مكرم عبيد، عمارة ٣", "أمام سيتي سنتر",
     "تيشيرت أسود — L — قطعتين\nبنطلون جينز — ٣٢ — قطعة", 1100, 70, "confirmed", 3],
    ["نورهان سامي", "01234567890", "الجيزة، المهندسين، شارع جامعة الدول، برج النيل", "جنب مترو البحوث",
     "عباية سوداء مطرزة — مقاس ٥٤ — قطعة", 1450, 65, "shipped", 26],
    ["كريم حسن", "01512345678", "الإسكندرية، العامرية، شارع المسجد الكبير", "أمام المدرسة الثانوية",
     "حذاء رياضي أبيض — ٤٢ — قطعة", 900, 50, "delivered", 30],
    ["هبة رضوان", "01098765432", "المنصورة، حي الجامعة، شارع الترعة", "جنب مستشفى الجامعة",
     "طقم أطفال وردي — ٦ سنوات — طقمين", 480, 75, "returned", 50],
  ];
  return base.map(([name, phone, address, landmark, items, subtotal, delivery, status, hoursAgo]) => ({
    id: uid() + Math.random(), demo: true, createdAt: now - hoursAgo * h,
    name, phone, address, landmark, items, subtotal, delivery, status, notes: "",
  }));
}
function toggleDemo() {
  if (orders.some(o => o.demo)) {
    orders = orders.filter(o => !o.demo); toast("اتحذفت البيانات التجريبية");
  } else {
    orders.push(...demoOrders()); toast("اتحملت بيانات تجريبية للتجربة 👀");
  }
  save(); render();
}
$("#demoBtn").addEventListener("click", toggleDemo);
$("#demoToggleBtn").addEventListener("click", () => { toggleDemo(); settingsModal.hidden = true; });
$("#clearAllBtn").addEventListener("click", () => {
  if (confirm("حذف كل الطلبات نهائيًا؟ مش هتقدر ترجعها.")) {
    orders = []; save(); render(); settingsModal.hidden = true; toast("اتحذفت كل الطلبات");
  }
});

/* ---------- رابط نموذج العميل ---------- */
function customerFormUrl() {
  const u = new URL(location.href);
  u.search = ""; u.hash = "";
  u.searchParams.set("order", "1");
  if (settings.shopName) u.searchParams.set("shop", settings.shopName);
  if (settings.shopPhone) u.searchParams.set("wa", waNumber(settings.shopPhone));
  return u.toString();
}
$("#shareFormBtn").addEventListener("click", async () => {
  if (!validPhone(settings.shopPhone)) {
    toast("حط رقم واتساب المحل في الإعدادات الأول ⚙️");
    $("#settingsBtn").click(); return;
  }
  const url = customerFormUrl();
  try {
    if (navigator.share) await navigator.share({ title: "نموذج طلب", url });
    else { await navigator.clipboard.writeText(url); toast("اتنسخ رابط نموذج الطلب 🔗 ابعته لعملائك"); }
  } catch { /* المستخدم لغى المشاركة */ }
});

/* ---------- تصدير CSV ---------- */
$("#exportBtn").addEventListener("click", () => {
  if (!orders.length) return toast("مفيش طلبات للتصدير");
  const head = ["التاريخ", "الاسم", "الموبايل", "العنوان", "علامة مميزة", "المنتجات",
                "قيمة المنتجات", "الشحن", "التحصيل", "الحالة", "ملاحظات"];
  const q = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = [...orders].sort((a, b) => a.createdAt - b.createdAt).map(o => [
    new Date(o.createdAt).toLocaleString("ar-EG"), o.name, o.phone, o.address,
    o.landmark, o.items.replace(/\n/g, " / "), o.subtotal, o.delivery,
    codOf(o), STATUS[o.status].label, o.notes,
  ].map(q).join(","));
  const blob = new Blob(["\uFEFF" + head.map(q).join(",") + "\n" + rows.join("\n")],
                        { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `طلبات-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click(); URL.revokeObjectURL(a.href);
  toast("اتصدّرت الطلبات CSV ⬇️");
});

/* ---------- وضع العميل (?order=1) ---------- */
const params = new URLSearchParams(location.search);
if (params.get("order")) {
  $("#shopView").hidden = true;
  $("#customerView").hidden = false;
  const shop = params.get("shop") || settings.shopName;
  if (shop) $("#customerShopName").textContent = `اطلب من ${shop}`;
  const shopWa = params.get("wa") || waNumber(settings.shopPhone);

  $("#customerForm").addEventListener("submit", e => {
    e.preventDefault();
    const f = e.target.elements;
    const data = {
      name: f.name.value.trim(), phone: f.phone.value.trim(),
      address: f.address.value.trim(), landmark: f.landmark.value.trim(),
      items: f.items.value.trim(), notes: f.notes.value.trim(),
    };
    const err = $("#customerError");
    if (!data.name || !data.address || !data.items)
      return showErr(err, "املأ الاسم والعنوان والمنتجات اللي عايزها.");
    if (!validPhone(data.phone))
      return showErr(err, "رقم الموبايل مش مظبوط، اكتبه بصيغة 01xxxxxxxxx.");
    err.hidden = true;

    /* لو العميل على نفس جهاز المحل يتحفظ الطلب في الدفتر مباشرة */
    orders.push({ id: uid(), createdAt: Date.now(), status: "new",
                  subtotal: 0, delivery: 0, ...data });
    save();

    const text = [
      `طلب جديد من نموذج الطلب 🛍️`,
      `الاسم: ${data.name}`,
      `الموبايل: ${data.phone}`,
      `العنوان: ${data.address}${data.landmark ? " (" + data.landmark + ")" : ""}`,
      `المنتجات: ${data.items}`,
      data.notes ? `ملاحظات: ${data.notes}` : "",
      `الدفع عند الاستلام، مستني تأكيد السعر والشحن.`,
    ].filter(Boolean).join("\n");

    const link = shopWa ? waLink(shopWa, text) : "#";
    $("#customerWaLink").href = link;
    $("#customerForm").hidden = true;
    $("#customerDone").hidden = false;
    if (shopWa) location.href = link;
  });
} else {
  applySettings();
  render();
}
