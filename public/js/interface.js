function notify(message, bad = false) {
  let t = $("toast");
  t.innerHTML = ico(bad ? "alert" : "check") + "<span></span>";
  t.lastElementChild.textContent = message;
  t.className = "toast" + (bad ? " bad" : "");
  if (!reducedMotion.matches && t.animate && t.getAnimations) {
    t.getAnimations().forEach((a) => a.cancel());
    t.animate(
      [
        { opacity: 0, transform: "translateY(10px)" },
        { opacity: 1, transform: "translateY(0)" },
      ],
      { duration: 210, easing: "cubic-bezier(.2,.7,.2,1)" },
    );
  }
  clearTimeout(t.timer);
  t.timer = setTimeout(() => t.classList.add("hide"), 4800);
}
function apply(s) {
  const next = {
    routes: s.routes,
    blocked: s.blocked,
    baseBlocked: s.baseBlocked,
  };
  if (JSON.stringify(data) === JSON.stringify(next) && !loading) return false;
  data = next;
  renderPopular();
  if (searched) renderResults();
  renderStats();
  return true;
}
async function refresh() {
  try {
    const changed = apply(await api("state"));
    loading = false;
    return changed;
  } catch (e) {
    $("popularGrid").innerHTML =
      '<div class="empty">' +
      esc(e.message) +
      ' <button class="text-button" id="retry">Повторить</button></div>';
    $("retry").onclick = refresh;
    notify(e.message, true);
  }
}
function setView(v) {
  if (v === "admin" && !$("admin")) { v = "shop"; location.hash = type; }
  const changed = view !== v;
  view = v;
  for (const id of ["shop", "admin", "bookings"])
    $(id)?.classList.toggle("hide", id !== v);
  $("navAir").classList.toggle("active", v === "shop" && type === "air");
  $("navBus").classList.toggle("active", v === "shop" && type === "bus");
  $("navBookings").classList.toggle("active", v === "bookings");
  document
    .querySelector(".admin-link")
    ?.classList.toggle("active", v === "admin");
  for (const el of document.querySelectorAll(
    ".nav button,.mode-toggle button,.admin-link",
  ))
    el.setAttribute("aria-pressed", String(el.classList.contains("active")));
  if (changed) window.scrollTo({ top: 0, behavior: "instant" });
  if (v === "admin") {
    renderStats();
    renderAdmin();
    refreshAdminQueues();
  }
  if (v === "bookings") renderMy();
}
function mode(t, reset = true) {
  const changed = type !== t;
  type = t;
  if (changed && reset) {
    $("from").value = t === "air" ? "PL" : "UA";
    $("to").value = t === "air" ? "FR" : "PL";
    searched = false;
    $("results").classList.add("hide");
  }
  $("tabAir").classList.toggle("active", t === "air");
  $("tabBus").classList.toggle("active", t === "bus");
  setView("shop");
  renderPopular();
  if (searched) renderResults();
}
function search() {
  if (!$("searchForm").reportValidity()) return;
  searched = true;
  renderResults();
  $("results").classList.remove("hide");
  $("results").scrollIntoView({
    behavior: reducedMotion.matches ? "instant" : "smooth",
    block: "start",
  });
  refresh();
}
function showRoute(id) {
  const r = data.routes.find((x) => x.id === id);
  if (!r) return;
  mode(r.type, false);
  $("from").value = r.from;
  $("to").value = r.to;
  search();
}
function renderPopular() {
  const ids =
      type === "air"
        ? ["a01", "a03", "a04", "a05"]
        : ["b01", "b02", "b04", "b05"],
    palette = [
      "linear-gradient(125deg,#14766f,#49a79d)",
      "linear-gradient(125deg,#576e8b,#9aadd0)",
      "linear-gradient(125deg,#bd6b4f,#e2ad83)",
      "linear-gradient(125deg,#43597a,#7e96a5)",
    ];
  const picks = ids
    .map((id) => data.routes.find((r) => r.id === id))
    .filter((r) => r && !blocked(r));
  $("popularGrid").innerHTML = picks.length
    ? picks
        .map(
          (r, i) =>
            '<button class="dest" data-route="' +
            r.id +
            '"><div class="dest-art" style="background:' +
            palette[i] +
            '"><i class="destination-code">' +
            ico("pin") +
            countryBadge(r.to) +
            '</i><span class="transport-tag">' +
            transportIcon(type) +
            (type === "air" ? "Самолёт" : "Автобус") +
            '</span></div><div class="dest-body"><div class="dest-title">' +
            esc(t(r.fromCity)) +
            " — " +
            esc(t(r.toCity)) +
            '</div><div class="dest-meta">' +
            esc(cName(r.to)) +
            " · " +
            esc(localizedDuration(r.duration)) +
            '</div><div class="dest-price">от <strong>' +
            fmt(r.cents) +
            "</strong></div></div></button>",
        )
        .join("")
    : '<div class="empty">Нет доступных популярных маршрутов.</div>';
}
function renderResults() {
  const from = $("from").value,
    to = $("to").value,
    date = $("date").value,
    n = Number($("passengers").value);
  $("resultTitle").textContent = cName(from) + " — " + cName(to);
  $("resultSub").textContent =
    (type === "air" ? "Авиабилеты" : "Автобусные билеты") +
    " · " +
    displayDate(date) +
    " · " +
    n +
    " пасс. · ";
  if (
    type === "air" &&
    (data.blocked.includes(from) || data.blocked.includes(to))
  ) {
    $("resultList").innerHTML =
      '<div class="alert"><div class="alert-icon">' +
      ico("alert") +
      '</div><div><h3>Авиабронирование недоступно</h3><p>Одно из выбранных направлений ограничено политикой безопасности Wayfar. Ограничение действует на отправление и прибытие. Это не подтверждение фактической доступности наземных маршрутов.</p><button class="text-button" id="tryBus">Проверить автобусы</button></div></div>';
    $("tryBus").onclick = () => {
      mode("bus", false);
      searched = true;
      renderResults();
    };
    return;
  }
  let routes = data.routes.filter(
    (r) => r.type === type && r.from === from && r.to === to && !blocked(r),
  );
  if (sort === "price") routes.sort((a, b) => a.cents - b.cents);
  else routes.sort((a, b) => a.departure.localeCompare(b.departure));
  if (!routes.length) {
    $("resultList").innerHTML =
      '<div class="empty"><div class="empty-icon">' +
      ico("globe") +
      '</div><h3>В каталоге пока нет маршрутов</h3><p>Страны доступны для поиска, но перевозчик или тестовый рейс ещё не добавлен.</p><button class="text-button" data-action="admin">Добавить маршрут в админ-панели</button></div>';
    return;
  }
  $("resultList").innerHTML =
    '<div class="results-top"><span style="color:var(--muted);font-size:14px">Найдено вариантов: ' +
    routes.length +
    '</span><select id="sort" aria-label="Сортировка"><option value="price">Сначала дешевле</option><option value="depart">Время отправления</option></select></div>' +
    routes
      .map(
        (r) =>
          '<article class="ticket-card"><div class="ticket-company"><span class="icon-circle">' +
          transportIcon(r.type) +
          '</span> Wayfar <small>Рейс</small></div><div class="stop"><div class="time">' +
          esc(r.departure) +
          "</div><strong>" +
          esc(t(r.fromCity)) +
          "</strong><small>" +
          esc(t(r.fromStop)) +
          '</small></div><div class="middle">' +
          esc(localizedDuration(r.duration)) +
          '<div class="journey-line"></div>Маршрут</div><div class="stop"><div class="time">' +
          esc(r.arrival) +
          "</div><strong>" +
          esc(t(r.toCity)) +
          "</strong><small>" +
          esc(t(r.toStop)) +
          '</small></div><div class="ticket-price"><div><strong>' +
          fmt(r.cents * n) +
          "</strong><small>за " +
          n +
          ' пасс.</small></div><button class="primary" data-book="' +
          r.id +
          '">Выбрать</button></div></article>',
      )
      .join("");
  $("sort").value = sort;
  $("sort").onchange = (e) => {
    sort = e.target.value;
    renderResults();
  };
}
function renderStats() {
  if (!$("stats")) return;
  $("stats").innerHTML =
    '<div class="stat">' +
    ico("compass") +
    "<span>Маршруты</span><b>" +
    data.routes.length +
    '</b></div><div class="stat">' +
    ico("globe") +
    "<span>Страны и территории</span><b>" +
    countries.length +
    '</b></div><div class="stat">' +
    ico("shield") +
    "<span>Ограничено для авиа</span><b>" +
    data.blocked.length +
    "</b></div>";
}
function renderAdmin() {
  if (!$("adminPanel")) return;
  for (const el of document.querySelectorAll("[data-admin]")) {
    el.classList.toggle("active", el.dataset.admin === adminPage);
    el.setAttribute("aria-pressed", String(el.dataset.admin === adminPage));
  }
  const p = $("adminPanel");
  if (adminPage === "prices") {
    p.innerHTML =
      '<h2>Тарифы билетов</h2><p>Изменения сохраняются на сервере и вступают в силу для новых бронирований. Суммы указаны в EUR за пассажира.</p><div class="admin-tools"><input class="filter-input" id="adminFilter" placeholder="Поиск города или страны" value="' +
      esc(adminFilter) +
      '"><select class="filter-input" id="adminType"><option value="all">Все типы</option><option value="air">Самолёты</option><option value="bus">Автобусы</option></select></div><div class="table-wrap"><table><thead><tr><th>Маршрут</th><th>Тип</th><th>Цена (€)</th><th></th></tr></thead><tbody id="pricesBody"></tbody></table></div>';
    $("adminType").value = adminType;
    $("adminFilter").oninput = (e) => {
      adminFilter = e.target.value;
      renderPrices();
    };
    $("adminType").onchange = (e) => {
      adminType = e.target.value;
      renderPrices();
    };
    renderPrices();
  } else if (adminPage === "new") {
    p.innerHTML =
      '<h2>Добавить маршрут</h2><p>Создайте новый рейс между любыми странами. Для авиарейсов ограничения проверяются автоматически.</p><form id="newRoute" class="new-route"><div class="field"><label>Тип транспорта</label><select name="type"><option value="air">Самолёт</option><option value="bus">Автобус</option></select></div><div class="field"><label>Цена за пассажира (€)</label><input type="number" name="price" min="1" max="100000" step=".01" required placeholder="99"></div><div class="field"><label>Страна отправления</label><select name="from">' +
      options() +
      '</select></div><div class="field"><label>Страна назначения</label><select name="to">' +
      options() +
      '</select></div><div class="field"><label>Город отправления</label><input name="fromCity" required maxlength="60" placeholder="Варшава"></div><div class="field"><label>Город прибытия</label><input name="toCity" required maxlength="60" placeholder="Париж"></div><div class="field"><label>Аэропорт / автовокзал</label><input name="fromStop" required maxlength="60" placeholder="WAW"></div><div class="field"><label>Аэропорт / автовокзал</label><input name="toStop" required maxlength="60" placeholder="CDG"></div><div class="field"><label>Время отправления</label><input type="time" name="departure" required></div><div class="field"><label>Время прибытия</label><input name="arrival" required placeholder="18:30 или 06:30 +1" maxlength="60"></div><div class="field wide"><label>Время в пути</label><input name="duration" required maxlength="60" placeholder="2 ч 30 мин"></div><button class="primary wide" type="submit">' +
      ico("plus") +
      "Добавить маршрут</button></form>";
    const f = $("newRoute");
    f.elements.from.value = "PL";
    f.elements.to.value = "FR";
    f.onsubmit = async (e) => {
      e.preventDefault();
      const b = Object.fromEntries(new FormData(f));
      b.cents = Math.round(Number(b.price) * 100);
      try {
        apply(await api("admin/route", b));
        notify("Маршрут добавлен");
        adminPage = "prices";
        renderAdmin();
      } catch (e) {
        notify(e.message, true);
      }
    };
  } else if (adminPage === "blocks") {
    p.innerHTML =
      '<h2>Ограничения авиаперелётов</h2><p>Запрет действует на авиабронирование в страну и из неё. Базовый список — консервативная политика сервиса это не актуальная авиационная сводка и не полный официальный список запретов. .</p><form id="blockForm" class="admin-tools"><select style="flex:1" class="filter-input" id="blockCode">' +
      options() +
      '</select><button class="primary" type="submit">' +
      ico("ban") +
      'Ограничить</button></form><div class="blocked-list">' +
      data.blocked
        .slice()
        .sort((a, b) => cName(a).localeCompare(cName(b), interfaceLanguage))
        .map(
          (c) =>
            '<div class="country-block"><div>' +
            countryBadge(c) +
            " " +
            esc(cName(c)) +
            "<small>" +
            (data.baseBlocked.includes(c)
              ? "Базовое ограничение"
              : "Добавлено админом") +
            "</small></div>" +
            (data.baseBlocked.includes(c)
              ? '<span class="tag">Защищено</span>'
              : '<button class="small-button" data-unblock="' +
                c +
                '">Снять</button>') +
            "</div>",
        )
        .join("") +
      "</div>";
    $("blockForm").onsubmit = async (e) => {
      e.preventDefault();
      try {
        apply(
          await api("admin/block", {
            code: $("blockCode").value,
            blocked: true,
          }),
        );
        renderAdmin();
        notify("Ограничение сохранено");
      } catch (e) {
        notify(e.message, true);
      }
    };
  } else if (adminPage === "requests") {
    p.innerHTML =
      '<h2>Заявки на поездку</h2><p></p><div id="requestQueue" class="queue-list"><div class="loading">Загрузка…</div></div>';
    refreshAdminQueues(true);
  } else if (adminPage === "support") {
    renderSupportAdmin();
  } else if (adminPage === "payments") {
        p.innerHTML =
      '<h2>Проверка оплаты</h2><div class="queue-notice"><div><strong></strong><p></p></div></div><div id="profileSettings"><div class="loading">Загрузка настроек…</div></div><h3 style="margin-top:27px">Заявления</h3><p></p><div id="paymentQueue" class="queue-list"><div class="loading">Загрузка…</div></div>';

    refreshAdminQueues(true);
    loadProfileEditor();
  } else {
    p.innerHTML =
      '<h2>Бронирования</h2><p>Заказы.</p><div id="orderList" class="loading">Загрузка…</div>';
    api("admin/bookings")
      .then((s) => {
        if (adminPage === "orders" && $("orderList"))
          $("orderList").innerHTML = bookingMarkup(s.bookings);
      })
      .catch((e) => {
        if ($("orderList")) $("orderList").textContent = e.message;
      });
  }
}
function renderPrices() {
  const q = adminFilter.trim().toLowerCase(),
    routes = data.routes.filter(
      (r) =>
        (adminType === "all" || r.type === adminType) &&
        (!q ||
          [
            r.fromCity,
            r.toCity,
            t(r.fromCity),
            t(r.toCity),
            cName(r.from),
            cName(r.to),
            r.id,
          ]
            .join(" ")
            .toLowerCase()
            .includes(q)),
    );
  $("pricesBody").innerHTML =
    routes
      .map(
        (r) =>
          "<tr><td><strong>" +
          esc(t(r.fromCity)) +
          " — " +
          esc(t(r.toCity)) +
          "</strong><small>" +
          countryBadge(r.from) +
          " " +
          esc(cName(r.from)) +
          " · " +
          countryBadge(r.to) +
          " " +
          esc(cName(r.to)) +
          (blocked(r) ? " · Ограничено" : "") +
          '</small></td><td><span class="type-pill ' +
          r.type +
          '">' +
          transportIcon(r.type) +
          (r.type === "air" ? "Авиа" : "Автобус") +
          '</span></td><td><input class="price-input" type="number" step=".01" min="1" max="100000" id="price-' +
          r.id +
          '" value="' +
          r.cents / 100 +
          '" aria-label="Цена ' +
          esc(t(r.fromCity)) +
          " " +
          esc(t(r.toCity)) +
          '"></td><td><button class="save" data-save="' +
          r.id +
          '">' +
          ico("save") +
          "Сохранить</button></td></tr>",
      )
      .join("") || '<tr><td colspan="4">Ничего не найдено</td></tr>';
}
