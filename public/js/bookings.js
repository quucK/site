let requestCache = [],
  paymentCache = [],
  customerRequests = [],
  customerBookings = [],
  knownCustomer = new Map(),
  knownAdmin = null,
  activeDemo = null,
  customerFingerprint = "",
  adminFingerprint = "",
  pollBusy = false;

const PROFILE_LABELS = {
  name: "Фамилия, имя, отчество",
  bank: "Банк",
  bic: "SWIFT / BIC",
  purpose: "Назначение",
  currency: "Валюта",
};
const SAMPLE_PURPOSE = {
  transport: "Поездка",
  service: "Услуга",
  other: "Теперация",
};
const SAMPLE_CURRENCY = ["EUR", "USD", "UAH", "PLN", "GBP"];
const sampleDefaults = (preset) => ({
  recipient: "Получатель " + (preset === "sample_b" ? "Б" : "А"),
  bank: "Банк пример " + (preset === "sample_b" ? "Б" : "А"),
  cardTail: "0000",
  ibanTail: "0000",
  bicLabel: "TEST",
  purpose: "transport",
  currency: "EUR",
});
let demoProfile = {
  preset: "sample_a",
  method: "both",
  fields: Object.keys(PROFILE_LABELS),
  sample: sampleDefaults("sample_a"),
  information: "none",
};
function safeSample(profile) {
  const d = sampleDefaults(profile.preset),
    v = profile.sample || d;
  const label = (x, f) =>
    typeof x === "string" &&
    x.trim().length >= 2 &&
    x.length <= 65 &&
    /^[\p{L} .'-]+$/u.test(x)
      ? x.trim()
      : f;
  const suffix = (x) =>
    typeof x === "string" && /^\d{4}$/.test(x) ? x : "0000";
  return {
    recipient: label(v.recipient, d.recipient),
    bank: label(v.bank, d.bank),
    cardTail: suffix(v.cardTail),
    ibanTail: suffix(v.ibanTail),
       bicLabel:
      typeof v.bicLabel === "string" && /^[A-Za-z0-9]{2,11}$/.test(v.bicLabel)
        ? v.bicLabel.toUpperCase()
        : "TEST",
    purpose: Object.hasOwn(SAMPLE_PURPOSE, v.purpose) ? v.purpose : "transport",
    currency: SAMPLE_CURRENCY.includes(v.currency) ? v.currency : "EUR",
  };
}

function sampleProfileValues(profile) {
  const v=safeSample(profile);
  return {
    name:" "+v.recipient,
    bank:" "+v.bank,
    bic:""+v.bicLabel+" ",
    purpose:SAMPLE_PURPOSE[v.purpose]+" — не переводить",
    currency:v.currency+""
  };
}
function renderSampleProfile(profile = demoProfile) {
  const values = sampleProfileValues(profile);
  const rawInfo =
    typeof profile.information === "string" ? profile.information.trim() : "";
  const noteText =
    rawInfo && rawInfo !== "none" ? rawInfo : "—";
  const keys = ["name", "bank", "note", "bic", "currency"];
  const rows = keys
    .filter((k) => k === "note" || profile.fields.includes(k))
    .map((k) => {
      const label = k === "note" ? "Номер карты" : PROFILE_LABELS[k];
      const value = k === "note" ? noteText : values[k];
      return (
        '<div class="profile-row"><span>' +
        esc(label) +
        "</span><b>" +
        esc(value) +
        "</b></div>"
      );
    })
    .join("");
  return (
    '<div class="payment-profile"><div class="profile-watermark">' +
    ico("alert") +
    "ПЛАТЁЖ</div>" +
    rows +
    "</div>"
  );
}
async function fetchDemoProfile() {
  try {
    const r = await api("demo/payment-profile");
    if (r.simulation && r.profile) demoProfile = r.profile;
    return demoProfile;
  } catch {
    return demoProfile;
  }
}
async function loadProfileEditor() {
  await fetchDemoProfile();
  const target = $("profileSettings");
  if (!target || view !== "admin" || adminPage !== "payments") return;
  const v = safeSample(demoProfile);
  target.innerHTML =
    '<div class="profile-layout"><div class="profile-editor"><h3>Платёжные реквизиты <h3><p class="profile-note"></p><form id="profileForm"><div class="field"><label for="sampleRecipient">Фамилия, имя, отчество </label><input id="sampleRecipient" name="recipient" maxlength="65" minlength="2" required placeholder="Получатель"></div><div class="field"><label for="sampleBank">Название банка </label><input id="sampleBank" name="bank" maxlength="65" minlength="2" required placeholder="Банк пример"></div><div class="field"><label for="sampleInformation">Номер карты</label><input id="sampleInformation" name="information" type="text" inputmode="numeric" maxlength="19" autocomplete="off" placeholder="0000 0000 0000 0000"></div><div class="field"><label for="sampleBic">Код SWIFT / BIC</label><input id="sampleBic" name="bicLabel" pattern="[A-Za-z0-9]{2,11}" maxlength="11" minlength="2" required><small class="profile-field-hint">2–11буквы. </small></div><div class="field"><label for="sampleCurrency">Валюта</label><select id="sampleCurrency" name="currency">' +
    SAMPLE_CURRENCY.map(
      (c) => '<option value="' + c + '">' + c + "</option>",
    ).join("") +
    '</select></div><strong style="font-size:14px">Отображаемые поля</strong><div class="profile-checks">' +
    Object.entries(PROFILE_LABELS)
      .filter(([k]) => k !== "purpose")
      .map(
        ([key, value]) =>
          '<label><input type="checkbox" name="fields" value="' +
          key +
          '" ' +
          (demoProfile.fields.includes(key) ? "checked" : "") +
          ">" +
          esc(value) +
          "</label>",
      )
      .join("") +
    '</div><button type="submit" class="primary">' +
    ico("save") +
    'Сохранить образец</button></form></div><div class="profile-preview"><h3>Вид у покупателя</h3><div id="samplePreview"></div><p class="profile-note"></p></div></div>';
  const f = $("profileForm");
  const infoInput = $("sampleInformation");
  const formatDigits = (val) =>
    String(val ?? "")
      .replace(/\D/g, "")
      .slice(0, 16)
      .replace(/(.{4})/g, "$1 ")
      .trim();
  const savedInfo =
    demoProfile.information && demoProfile.information !== "none"
      ? demoProfile.information
      : "";
  infoInput.value = formatDigits(savedInfo);
  infoInput.addEventListener("input", () => {
    infoInput.value = formatDigits(infoInput.value);
    preview();
  });
  for (const key of ["recipient", "bank", "bicLabel", "currency"])
    f.elements[key].value = v[key];
  const read = () => ({
    preset: "sample_a",
    method: "both",
    fields: Array.from(f.querySelectorAll('input[name="fields"]:checked')).map(
      (x) => x.value,
    ),
    information: formatDigits(infoInput.value) || "none",
    sample: {
      ...Object.fromEntries(
        ["recipient", "bank", "bicLabel", "currency"].map((k) => [
          k,
          f.elements[k].value,
        ]),
      ),
      purpose: "transport",
      cardTail: "0000",
      ibanTail: "0000",
    },
  });
  const preview = () => {
    $("samplePreview").innerHTML = renderSampleProfile(read());
  };
  f.oninput = preview;
  f.onchange = preview;
  preview();
  f.onsubmit = async (e) => {
    e.preventDefault();
    preview();
    if (!f.reportValidity()) return;
    const btn = f.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      const r = await api("admin/demo-payment-profile", read());
      demoProfile = r.profile;
      notify("Настройки неплатёжного образца сохранены.");
      preview();
    } catch (err) {
      notify(err.message, true);
    } finally {
      btn.disabled = false;
    }
  };
}



function statusMarkup(status, kind) {
  const labels =
    kind === "request"
      ? {
          pending: "Ожидает решения",
          available: "Доступность подтверждена",
          unavailable: "Нет доступности",
        }
      : {
          none: "Не проверялась",
          pending: "Ожидает проверки",
          approved: "Подтверждено",
          rejected: "Отклонено",
        };
  return (
    '<span class="status ' +
    esc(status) +
    '">' +
    ico(
      status === "available" || status === "approved"
        ? "check"
        : status === "unavailable" || status === "rejected"
          ? "close"
          : "info",
    ) +
    esc(labels[status] || status) +
    "</span>"
  );
}
function requestMarkup(list, isAdmin = false) {
  if (!list.length)
    return '<div class="empty"><h3>Заявок пока нет</h3><p>Здесь появятся запросы на проверку доступности поездок.</p></div>';
  return (
    '<div class="queue-list">' +
    list
      .map((x) => {
        const r = JSON.parse(x.route),
          pending = x.status === "pending";
        return (
          '<article class="review-card"><div class="review-top"><div><div class="review-route">' +
          esc(t(r.fromCity)) +
          " — " +
          esc(t(r.toCity)) +
          '</div><div class="review-meta">' +
          esc(x.id) +
          " · " +
          esc(displayDate(x.trip_date)) +
          " · " +
          x.passengers +
          " пасс.</div></div>" +
          statusMarkup(x.status, "request") +
          '</div><div class="review-body">Ориентировочный тариф: ' +
          fmt(x.estimated_total) +
          " · Оплата не запрашивается. " +
          (x.status === "available"
            ? "Доступность согласована; билет ещё не оформлен."
            : x.status === "unavailable"
              ? "Перевозчик не подтвердил заявку."
              : "Требуется проверка наличия мест у перевозчика.") +
          "</div>" +
          (isAdmin && pending
            ? '<div class="review-actions"><label class="availability-check"><input type="checkbox" data-confirm-availability="' +
              esc(x.id) +
              '">Я проверил доступность у реального перевозчика</label><button class="primary" data-request-decision="' +
              esc(x.id) +
              '" data-decision="available" disabled>' +
              ico("check") +
              'Подтвердить доступность</button><button class="small-button decision-reject" data-request-decision="' +
              esc(x.id) +
              '" data-decision="unavailable">' +
              ico("close") +
              "Отклонить заявку</button></div>"
            : "") +
          "</article>"
        );
      })
      .join("") +
    "</div>"
  );
}
function paymentReviewMarkup(list) {
  if (!list.length)
    return '<div class="empty"><h3>Нет заявлений об оплате</h3><p>Создайте заказ, затем выберите оплату. .</p></div>';
  return (
    '<div class="queue-list">' +
    list
      .map((x) => {
        const r = JSON.parse(x.route);
        return (
          '<article class="review-card"><div class="review-top"><div><div class="review-route">' +
          esc(t(r.fromCity)) +
          " — " +
          esc(t(r.toCity)) +
          '</div><div class="review-meta">' +
          esc(x.booking_id) +
          " · " +
          esc(displayDate(x.trip_date)) +
          " · " +
          x.passengers +
          " пасс.</div></div>" +
          statusMarkup(x.status, "demo") +
          '</div><div class="review-body" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><span>Сумма: <strong>' +
          fmt(x.total) +
          "</strong></span>" +
          (x.mtcn
            ? '<span style="background:#f3f6f6;border:1px solid #d7e0e0;border-radius:8px;padding:6px 12px;font-size:14px">MTCN: <strong>' +
              esc(x.mtcn) +
              "</strong></span>"
            : "") +
          "</div>" +
          (x.passenger
            ? '<div style="margin-top:8px;padding:10px 12px;background:#f8fafa;border:1px solid #e1e8e8;border-radius:8px;font-size:13px;line-height:1.5"><strong>Passenger:</strong> ' +
              esc((x.passenger.firstName || "") + " " + (x.passenger.lastName || "")) +
              " · <strong>DOB:</strong> " + esc(x.passenger.dob || "—") +
              " · <strong>Doc:</strong> " + esc(x.passenger.document || "—") +
              "<br><strong>Phone:</strong> " + esc(x.passenger.phone || "—") +
              " · <strong>Email:</strong> " + esc(x.passenger.email || "—") +
              "</div>"
            : "") +

          (x.status === "pending"
            ? '<div class="review-actions"><button class="primary" data-demo-decision="' +
              esc(x.booking_id) +
              '" data-decision="approved">' +
              ico("check") +
              'Подтвердить </button><button class="small-button decision-reject" data-demo-decision="' +
              esc(x.booking_id) +
              '" data-decision="rejected">' +
              ico("close") +
              "Отклонить </button></div>"
            : "") +
          "</article>"
        );
      })
      .join("") +
    "</div>"
  );
}
function updateBadges() {
  const n = requestCache.filter((x) => x.status === "pending").length,
    m = paymentCache.filter((x) => x.status === "pending").length;
  for (const [id, count] of [
    ["requestBadge", n],
    ["paymentBadge", m],
  ]) {
    const el = $(id);
    if (el) {
      el.textContent = count;
      el.classList.toggle("hide", count === 0);
    }
  }
}
async function refreshAdminQueues(force = false) {
  try {
    const [a, b] = await Promise.all([
      api("admin/requests"),
      api("admin/demo-payments"),
    ]);
    requestCache = a.requests;
    paymentCache = b.reviews;
    updateBadges();
    const pending = new Set([
      ...requestCache.filter((x) => x.status === "pending").map((x) => x.id),
      ...paymentCache
        .filter((x) => x.status === "pending")
        .map((x) => x.booking_id),
    ]);
    if (knownAdmin && !force && [...pending].some((id) => !knownAdmin.has(id)))
      notify("Поступила новая заявка или аявление об оплате.");
    knownAdmin = pending;
    const sig = JSON.stringify([requestCache, paymentCache, adminPage]);
    if (force || sig !== adminFingerprint) {
      adminFingerprint = sig;
      if (view === "admin" && adminPage === "requests" && $("requestQueue"))
        $("requestQueue").innerHTML = requestMarkup(requestCache, true);
      if (view === "admin" && adminPage === "payments" && $("paymentQueue"))
        $("paymentQueue").innerHTML = paymentReviewMarkup(paymentCache);
    }
  } catch (e) {
    if ($("requestQueue") && adminPage === "requests")
      $("requestQueue").textContent = e.message;
    if ($("paymentQueue") && adminPage === "payments")
      $("paymentQueue").textContent = e.message;
  }
}
async function refreshCustomerQueues(force = false) {
  try {
    const [a, b] = await Promise.all([api("requests"), api("bookings")]);
    customerRequests = a.requests;
    customerBookings = b.bookings;
    for (const r of customerRequests) {
      const key = "r:" + r.id,
        prev = knownCustomer.get(key);
      if (prev && prev !== r.status) {
        notify(
          r.status === "available"
            ? "Администратор отметил доступность поездки. Билет не выдан."
            : "Заявка на поездку отклонена.",
          r.status === "unavailable",
        );
      }
      knownCustomer.set(key, r.status);
    }
    for (const r of customerBookings) {
      const key = "d:" + r.id,
        status = r.demo_payment_status || "none",
        prev = knownCustomer.get(key);
      if (prev && prev !== status && status !== "pending")
        notify(
          status === "approved"
            ? "Проверка оплаты подтверждена. Деньги переведены."
            : "Проверка оплаты отклонена.",
          status === "rejected",
        );
      knownCustomer.set(key, status);
      if (
        activeDemo &&
        activeDemo.id === r.id &&
        activeDemo.status !== status
      ) {
        activeDemo.status = status;
        drawDemoPayment();
      }
    }
    const sig = JSON.stringify([customerRequests, customerBookings]);
    if (force || sig !== customerFingerprint) {
      customerFingerprint = sig;
      if (view === "bookings") {
        if ($("myRequests"))
          $("myRequests").innerHTML = requestMarkup(customerRequests);
        if ($("myBookings"))
          $("myBookings").innerHTML = bookingMarkup(customerBookings);
      }
    }
  } catch (e) {
    if (force && view === "bookings") {
      $("myRequests").innerHTML =
        '<div class="empty">' + esc(e.message) + "</div>";
      $("myBookings").innerHTML =
        '<div class="empty">' + esc(e.message) + "</div>";
    }
  }
}
function openDemoPayment(id, total, status = "none") {
  activeDemo = { id, total, status, step: status === "none" ? "passenger" : "payment", passenger: null };
  drawDemoPayment();
  fetchDemoProfile().then(() => {
    if (activeDemo?.id === id && activeDemo.status === "none" && activeDemo.step === "payment")
      drawDemoPayment();
  });
}
function drawDemoPayment() {
  if (!activeDemo) return;
  const x = activeDemo;
  if (x.status === "none" && x.step === "passenger") {
    const p = x.passenger || { firstName: "", lastName: "", dob: "", document: "", phone: "", email: "" };
    $("modals").innerHTML =
      '<div class="modal-back" id="modalBack"><section class="modal" role="dialog" aria-modal="true" aria-label="Passenger details"><button class="close" id="modalClose" aria-label="Close">' +
      ico("close") +
      '</button><span class="tag">● Step 1 of 2</span><h2 style="margin-top:10px">Passenger details</h2><div class="kv"><span>Order</span><b>' +
      esc(x.id) +
      '</b></div><form id="passengerStepForm" style="margin-top:12px"><div class="field"><label for="paxFirst">First Name</label><input id="paxFirst" required maxlength="50" placeholder="John" value="' +
      esc(p.firstName) +
      '"></div><div class="field"><label for="paxLast">Last Name</label><input id="paxLast" required maxlength="50" placeholder="Doe" value="' +
      esc(p.lastName) +
      '"></div><div class="field"><label for="paxDob">Date of Birth</label><input id="paxDob" type="date" required value="' +
      esc(p.dob) +
      '"></div><div class="field"><label for="paxDoc">Passport / ID Number</label><input id="paxDoc" required minlength="4" maxlength="30" placeholder="AB1234567" value="' +
      esc(p.document) +
      '"></div><div class="field"><label for="paxPhone">Phone Number</label><input id="paxPhone" type="tel" required minlength="6" maxlength="25" placeholder="+1 234 567 8900" value="' +
      esc(p.phone) +
      '"></div><div class="field"><label for="paxEmail">Email</label><input id="paxEmail" type="email" required maxlength="80" placeholder="john.doe@example.com" value="' +
      esc(p.email) +
      '"></div><button type="submit" class="primary" style="margin-top:8px">' +
      ico("check") +
      "Continue to payment</button></form></section></div>";
    $("modalClose").onclick = closeModal;
    $("modalBack").onclick = (e) => {
      if (e.target === $("modalBack")) closeModal();
    };
    $("passengerStepForm").onsubmit = (e) => {
      e.preventDefault();
      if (!$("passengerStepForm").reportValidity()) return;
      x.passenger = {
        firstName: $("paxFirst").value.trim(),
        lastName: $("paxLast").value.trim(),
        dob: $("paxDob").value.trim(),
        document: $("paxDoc").value.trim(),
        phone: $("paxPhone").value.trim(),
        email: $("paxEmail").value.trim(),
      };
      x.step = "payment";
      drawDemoPayment();
    };
    return;
  }
  const title =
    x.status === "approved"
      ? "Check complete"
      : x.status === "rejected"
        ? "Check Canceled"
        : x.status === "pending"
          ? "Awaiting review"
          : "Check order";
  const detail =
    x.status === "pending"
      ? ""
      : x.status === "approved"
        ? "The administrator confirmed the payment."
        : x.status === "rejected"
          ? "The administrator declined the payment."
          : "";
  $("modals").innerHTML =
    '<div class="modal-back" id="modalBack"><section class="modal" role="dialog" aria-modal="true" aria-label="' +
    esc(title) +
    '"><button class="close" id="modalClose" aria-label="Закрыть">' +
    ico("close") +
    '</button><span class="tag">● Оплата</span><h2 style="margin-top:10px">' +
    esc(title) +
    '</h2><div class="kv"><span>Заказ</span><b>' +
    esc(x.id) +
    '</b></div><div class="kv"><span>Сумма</span><b>' +
    fmt(x.total) +
    '</b></div><div class="payment-state ' +
    esc(x.status) +
    '">' +
    ico(
      x.status === "approved"
        ? "check"
        : x.status === "rejected"
          ? "alert"
          : "info",
    ) +
    "<div>" +
    esc(detail) +
    "</div></div>" +
    (x.status === "none" ? renderSampleProfile() : "") +
    (x.status === "none"
      ? '<div class="field" style="margin-top:14px"><label for="mtcnInput">MTCN (Money Transfer Control Number)</label><input id="mtcnInput" type="text" inputmode="numeric" maxlength="12" autocomplete="off" placeholder="000-000-0000"><small class="profile-field-hint">Please enter your 10-digit MTCN and click the green button below.</small></div>'
      : "") +
    (x.status === "none"
      ? '<button type="button" class="primary" id="demoClaim">' +
        ico("check") +
        'Проверка оплаты</button><button type="button" class="small-button" id="backPassenger" style="width:100%;margin-top:8px;justify-content:center">Edit passenger details</button>'
      : '<button type="button" class="primary" id="demoDone">' +
        ico("ticket") +
        "К моим заказам</button>") +
    "</section></div>";
  $("modalClose").onclick = closeModal;
  $("modalBack").onclick = (e) => {
    if (e.target === $("modalBack")) closeModal();
  };
  if ($("backPassenger")) {
    $("backPassenger").onclick = () => {
      x.step = "passenger";
      drawDemoPayment();
    };
  }
  const mtcnEl = $("mtcnInput");
  const formatMtcn = (val) => {
    const digits = String(val ?? "").replace(/\D/g, "").slice(0, 10);
    if (digits.length > 6) {
      return digits.slice(0, 3) + "-" + digits.slice(3, 6) + "-" + digits.slice(6);
    }
    if (digits.length > 3) {
      return digits.slice(0, 3) + "-" + digits.slice(3);
    }
    return digits;
  };
  if (mtcnEl) {
    mtcnEl.addEventListener("input", () => {
      mtcnEl.value = formatMtcn(mtcnEl.value);
    });
  }

  if ($("demoClaim"))
    $("demoClaim").onclick = async () => {
      const btn = $("demoClaim");
      const rawMtcn = mtcnEl ? mtcnEl.value.replace(/\D/g, "") : "";
      if (rawMtcn.length !== 10) {
        notify("Please enter a valid 10-digit MTCN.", true);
        if (mtcnEl) mtcnEl.focus();
        return;
      }
      btn.disabled = true;
      try {
        const r = await api("demo/payment", { id: x.id, mtcn: formatMtcn(rawMtcn), passenger: x.passenger });
        if (activeDemo?.id === x.id) {
          activeDemo.status = r.status;
          knownCustomer.set("d:" + x.id, r.status);
          drawDemoPayment();
          notify("The application has been sent to the administrator.");
        }
      } catch (e) {
        notify(e.message, true);
        if (btn.isConnected) btn.disabled = false;
      }
    };

  if ($("demoDone"))
    $("demoDone").onclick = () => {
      closeModal();
      location.hash = "bookings";
      setView("bookings");
    };
}
async function submitTripRequest() {
  const x = current;
  if (!x || x.r.type !== "bus") return;
  const btn = $("requestRide");
  if (btn) btn.disabled = true;
  try {
    const r = await api("request", {
      id: x.id,
      date: x.date,
      passengers: x.passengers,
    });
    $("modals").innerHTML =
      '<div class="modal-back"><div class="modal"><div class="icon-circle success-icon" style="width:54px;height:54px;margin-bottom:14px">' +
      ico("check") +
      "</div><h2>Заявка отправлена</h2><p>Номер: <strong>" +
      esc(r.id) +
      '</strong></p><div class="notice">Заявка отправлена администратору. Статус доступен в разделе «Мои бронирования». Ничего оплачивать не нужно. Это не билет.</div><button class="primary" id="requestDone">Мои заявки</button></div></div>';
    current = null;
    $("requestDone").onclick = () => {
      closeModal();
      location.hash = "bookings";
      setView("bookings");
    };
  } catch (e) {
    notify(e.message, true);
    if (btn?.isConnected) btn.disabled = false;
  }
}

function bookingMarkup(list) {
  return list.length
    ? list
        .map((x) => {
          const r = JSON.parse(x.route),
            st = x.demo_payment_status || "none";
          return (
            '<div class="booking-item"><span class="icon-circle">' +
            transportIcon(r.type) +
            '</span><div class="detail"><strong>' +
            esc(t(r.fromCity)) +
            " — " +
            esc(t(r.toCity)) +
            "</strong><small>" +
            esc(x.id) +
            " · " +
            esc(displayDate(x.trip_date)) +
            " · " +
            x.passengers +
            ' пасс.</small></div><div class="booking-buttons">' +
            statusMarkup(st, "demo") +
            (view === "bookings"
              ? '<button class="small-button" data-demo-open="' +
                esc(x.id) +
                '" data-demo-total="' +
                x.total +
                '" data-demo-status="' +
                esc(st) +
                '">' +
                ico("euro") +
                (st === "none" ? "Проверить заказ" : "Статус проверки") +
                "</button>"
              : "") +
            "</div><strong>" +
            fmt(x.total) +
            "</strong></div>"
          );
        })
        .join("")
    : '<div class="empty"><h3>Заказов пока нет</h3><p>После подтверждения аказа он появится здесь.</p></div>';
}
async function renderMy() {
  $("myRequests").innerHTML = '<div class="loading">Загрузка…</div>';
  $("myBookings").innerHTML = '<div class="loading">Загрузка…</div>';
  await refreshCustomerQueues(true);
}
function openBooking(id) {
  const r = data.routes.find((x) => x.id === id);
  if (!r || blocked(r)) return;
  current = {
    id,
    date: $("date").value,
    passengers: Number($("passengers").value),
    cents: r.cents,
    r,
  };
  drawModal();
}
function drawModal(msg = "") {
  const x = current,
    r = x.r;
  $("modals").innerHTML =
    '<div class="modal-back" id="modalBack"><div class="modal" role="dialog" aria-modal="true" aria-label="Подтверждение бронирования"><button class="close" id="modalClose" aria-label="Закрыть">' +
    ico("close") +
    '</button><h2>Подтверждение заказа</h2><span class="tag">' +
    transportIcon(r.type) +
    (r.type === "air" ? "Авианаправление" : "Автобусное направление") +
    '</span><div class="route">' +
    esc(t(r.fromCity)) +
    " — " +
    esc(t(r.toCity)) +
    '</div><div class="kv"><span>Дата</span><b>' +
    esc(displayDate(x.date)) +
    '</b></div><div class="kv"><span>Отправление</span><b>' +
    esc(r.departure) +
    '</b></div><div class="kv"><span>Пассажиры</span><b>' +
    x.passengers +
    '</b></div><div class="kv"><span>Тариф за пассажира</span><b>' +
    fmt(x.cents) +
    '</b></div><div class="total">Итого <strong>' +
    fmt(x.cents * x.passengers) +
    "</strong></div>" +
    (msg
      ? '<div class="alert" style="font-size:14px">' + esc(msg) + "</div>"
      : "") +
    '<button class="primary" id="confirmBook">' +
    ico("check") +
    "Создать заказ</button>" +
    "</div></div>";
  $("modalClose").onclick = closeModal;
  $("modalBack").onclick = (e) => {
    if (e.target === $("modalBack")) closeModal();
  };
  $("confirmBook").onclick = confirmBooking;
  $("confirmBook").focus();
}
function closeModal() {
  const back = $("modals").firstElementChild;
  current = null;
  activeDemo = null;
  if (!back) return;
  if (reducedMotion.matches) {
    back.remove();
    return;
  }
  back.classList.add("closing");
  setTimeout(() => back.remove(), 160);
}
async function confirmBooking() {
  const x = current;
  if (!x) return;
  $("confirmBook").disabled = true;
  $("confirmBook").innerHTML =
    '<span class="spinner" aria-hidden="true">' +
    ico("loader") +
    "</span>Подтверждаем…";
  try {
    const r = await api("book", {
      id: x.id,
      date: x.date,
      passengers: x.passengers,
      cents: x.cents,
    });
    $("modals").innerHTML =
      '<div class="modal-back"><div class="modal"><div class="icon-circle success-icon" style="width:54px;height:54px;font-size:29px;margin-bottom:14px">' +
      ico("check") +
      "</div><h2>Заказ создан</h2><p>Номер бронирования: <strong>" +
      esc(r.id) +
      '</strong></p><div class="kv"><span>Сумма</span><b>' +
      fmt(r.total) +
      '</b></div><div class="order-actions"><button type="button" class="primary" id="demoFromOrder">' +
      ico("euro") +
      'Проверить заказ</button><button type="button" class="small-button" id="goBookings">' +
      ico("ticket") +
      'Мои бронирования</button><button type="button" class="small-button" id="backSearch">' +
      ico("search") +
      'Вернуться к поиску</button></div></div></div>';
    $("demoFromOrder").onclick = () => openDemoPayment(r.id, r.total);
    $("goBookings").onclick = () => {
      closeModal();
      setView("bookings");
      location.hash = "bookings";
    };
    $("backSearch").onclick = closeModal;
    current = null;
  } catch (e) {
    if (e.status === 409 && e.data.cents) {
      x.cents = e.data.cents;
      drawModal(e.message);
      refresh();
    } else {
      notify(e.message, true);
      if (e.status === 403) {
        closeModal();
        refresh();
      } else if ($("confirmBook")) {
        $("confirmBook").disabled = false;
        $("confirmBook").innerHTML =
          ico("check") + "Создать заказ";
      }
    }
  }
}
