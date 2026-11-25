/* =========================================================
   CASA LUMA MENU  —  edit this part to change the menu
   ---------------------------------------------------------
   - name:  dish name
   - price: number in rupees (shown as "Rs 299")
   - veg:   true = green dot, false = red dot
   ========================================================= */
const MENU = [
  {
    category: "Pizza",
    emoji: "🍕",
    items: [
      { name: "Margherita Melt",    price: 299, veg: true },
      { name: "Spicy Paneer Pizza", price: 349, veg: true },
      { name: "BBQ Chicken Pizza",  price: 379, veg: false },
    ],
  },
  {
    category: "Pasta",
    emoji: "🍝",
    items: [
      { name: "Creamy Alfredo",              price: 299, veg: true },
      { name: "Pink Sauce Pasta",            price: 319, veg: true },
      { name: "Classic Creamy Chicken Pasta", price: 359, veg: false },
    ],
  },
  {
    category: "Mexican",
    emoji: "🌮",
    items: [
      { name: "Loaded Nachos",     price: 279, veg: true },
      { name: "Mexican Veg Tacos", price: 299, veg: true },
      { name: "Chicken Tacos",     price: 329, veg: false },
      { name: "Cheesy Quesadilla", price: 279, veg: true },
    ],
  },
  {
    category: "Sips",
    emoji: "🥤",
    items: [
      { name: "Berry Fizz",  price: 149, veg: true },
      { name: "Peach Pop",   price: 149, veg: true },
      { name: "Mango Chill", price: 159, veg: true },
    ],
  },
  {
    category: "Sweet Things",
    emoji: "🍰",
    items: [
      { name: "Chocolate Lava Hug", price: 199, veg: true },
      { name: "Cookie Crush",       price: 219, veg: true },
      { name: "Classic Tiramisu",   price: 249, veg: true },
    ],
  },
];

/* =========================================================
   SHOP SETTINGS  —  coupon code, discount, popular picks
   ========================================================= */
const COUPON_CODE = "LUMA10";
const COUPON_PERCENT = 10;

// Dishes shown in "Popular at Casa Luma". Use the exact dish names from MENU above.
const POPULAR = [
  "Margherita Melt",
  "Pink Sauce Pasta",
  "Loaded Nachos",
  "Berry Fizz",
  "Chocolate Lava Hug",
];

/* =========================================================
   PAGE CODE  —  you shouldn't need to change anything below
   to update the menu. It builds the page from MENU above.
   ========================================================= */

/* ---------- Small helpers ---------- */
function $(id) { return document.getElementById(id); }
function money(n) { return "Rs " + n; }
function prefersReducedMotion() {
  return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

// Turn "Margherita Melt" into "margherita-melt" (used to identify dishes)
function makeId(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

// Look up any dish quickly by its id. Each dish also remembers its category.
const DISHES = {};
MENU.forEach(function (section) {
  const catId = makeId(section.category);
  section.items.forEach(function (dish) {
    dish.id = makeId(dish.name);
    dish.cat = catId;
    dish.emoji = section.emoji;
    DISHES[dish.id] = dish;
  });
});

function dotHtml(dish) {
  const cls = dish.veg ? "veg" : "non-veg";
  const label = dish.veg ? "Vegetarian" : "Non-vegetarian";
  return '<span class="dot ' + cls + '" role="img" aria-label="' + label + '"></span>';
}

/* The Add button and the − 1 + stepper live together in one little box.
   Only one of them is visible at a time (script decides which). */
function controlsHtml(dish) {
  return (
    '<div class="ctl" data-id="' + dish.id + '">' +
      '<button type="button" class="add-btn" data-act="add" aria-label="Add ' + dish.name + '">Add +</button>' +
      '<div class="stepper" hidden>' +
        '<button type="button" class="step-btn" data-act="dec" aria-label="One less ' + dish.name + '">−</button>' +
        '<span class="step-num" aria-live="polite">1</span>' +
        '<button type="button" class="step-btn" data-act="inc" aria-label="One more ' + dish.name + '">+</button>' +
      "</div>" +
    "</div>"
  );
}

/* ---------- Build the page: popular picks, category nav, menu ---------- */
const menuEl = $("menu");

// Popular picks (horizontal row at the very top)
(function buildPopular() {
  const cards = POPULAR.map(function (name) {
    const dish = DISHES[makeId(name)];
    if (!dish) { return ""; }           // ignore names that aren't on the menu
    return (
      '<li class="pop-card">' +
        '<button type="button" class="pop-main" data-goto="' + dish.id + '" aria-label="Show ' + dish.name + ' in the menu">' +
          '<span class="pop-emoji" aria-hidden="true">' + dish.emoji + "</span>" +
          '<span class="pop-name">' + dotHtml(dish) + "<span>" + dish.name + "</span></span>" +
          '<span class="pop-price">' + money(dish.price) + "</span>" +
        "</button>" +
        controlsHtml(dish) +
      "</li>"
    );
  }).join("");

  const section = document.createElement("section");
  section.className = "popular";
  section.setAttribute("aria-labelledby", "popularTitle");
  section.innerHTML =
    '<div class="popular-head">' +
      '<h2 id="popularTitle">Popular at Casa Luma ✦</h2>' +
      "<p>The little favourites our kitchen loves</p>" +
    "</div>" +
    '<ul class="popular-row">' + cards + "</ul>";
  menuEl.appendChild(section);
})();

// Category sections + sticky nav pills
const navInner = $("catNavInner");

MENU.forEach(function (section) {
  const catId = makeId(section.category);
  const sectionEl = document.createElement("section");
  sectionEl.className = "category";
  sectionEl.id = "cat-" + catId;
  sectionEl.dataset.cat = catId;

  const dishesHtml = section.items.map(function (dish) {
    return (
      '<li class="dish" id="dish-' + dish.id + '">' +
        '<div class="dish-info">' +
          '<h3 class="dish-name">' + dotHtml(dish) + dish.name + "</h3>" +
          '<p class="dish-price">' + money(dish.price) + "</p>" +
        "</div>" +
        controlsHtml(dish) +
      "</li>"
    );
  }).join("");

  sectionEl.innerHTML =
    '<h2 class="category-title">' + section.category +
      ' <span class="cat-emoji" aria-hidden="true">' + section.emoji + "</span></h2>" +
    '<ul class="dish-list">' + dishesHtml + "</ul>";
  menuEl.appendChild(sectionEl);

  const pill = document.createElement("button");
  pill.type = "button";
  pill.className = "cat-pill";
  pill.dataset.target = "cat-" + catId;
  pill.textContent = section.category;
  navInner.appendChild(pill);
});

/* ---------- Saved state (localStorage) ---------- */
const CART_KEY = "casaLumaCart";
const COUPON_KEY = "casaLumaCoupon";
const SOUND_KEY = "casaLumaSound";

let cart = {};            // { dishId: quantity }
let couponApplied = false;
let soundOn = true;

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(CART_KEY) || "{}");
    Object.keys(saved).forEach(function (id) {
      const qty = Number(saved[id]);
      // ignore dishes that no longer exist on the menu
      if (DISHES[id] && qty > 0) { cart[id] = Math.floor(qty); }
    });
    couponApplied = localStorage.getItem(COUPON_KEY) === COUPON_CODE;
    soundOn = localStorage.getItem(SOUND_KEY) !== "off";
  } catch (e) {
    cart = {};
    couponApplied = false;
    soundOn = true;
  }
}

function saveState() {
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    if (couponApplied) {
      localStorage.setItem(COUPON_KEY, COUPON_CODE);
    } else {
      localStorage.removeItem(COUPON_KEY);
    }
  } catch (e) { /* storage unavailable: the cart just won't be remembered */ }
}

function saveSoundPref() {
  try { localStorage.setItem(SOUND_KEY, soundOn ? "on" : "off"); } catch (e) { /* ignore */ }
}

/* ---------- Sounds (Web Audio API, no audio files) ---------- */
let audioCtx = null;

// Created lazily, only after the person has clicked something.
function getAudio() {
  if (audioCtx) { return audioCtx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) { return null; }
  try { audioCtx = new AC(); } catch (e) { audioCtx = null; }
  return audioCtx;
}

// One tiny sound: starts at `freq`, glides to `endFreq`, fades out quickly.
function blip(freq, endFreq, delay, length, type, volume) {
  const ctx = getAudio();
  if (!ctx) { return; }
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type || "sine";
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq) { osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + length); }
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + length);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + length + 0.03);
}

const SOUNDS = {
  add:    function () { blip(520, 900, 0, 0.09, "sine", 0.07); },       // tiny pop
  inc:    function () { blip(700, 1000, 0, 0.07, "sine", 0.06); },      // soft click up
  dec:    function () { blip(480, 300, 0, 0.08, "sine", 0.06); },       // soft click down
  coupon: function () { blip(880, 0, 0, 0.14, "triangle", 0.06); blip(1175, 0, 0.1, 0.2, "triangle", 0.06); },
  order:  function () { [660, 880, 1100, 1320].forEach(function (f, i) { blip(f, 0, i * 0.11, 0.22, "triangle", 0.06); }); },
};

function playSound(name) {
  if (!soundOn) { return; }
  try {
    const ctx = getAudio();
    if (!ctx) { return; }
    if (ctx.state === "suspended" && ctx.resume) {
      const p = ctx.resume();
      if (p && p.catch) { p.catch(function () {}); }
    }
    SOUNDS[name]();
  } catch (e) { /* if audio is blocked, the site simply stays quiet */ }
}

function renderSoundBtn() {
  const btn = $("soundBtn");
  btn.textContent = soundOn ? "🔊" : "🔇";
  btn.setAttribute("aria-pressed", soundOn ? "true" : "false");
  btn.setAttribute("aria-label", soundOn ? "Sound is on. Tap to turn it off" : "Sound is off. Tap to turn it on");
}

$("soundBtn").addEventListener("click", function () {
  soundOn = !soundOn;
  saveSoundPref();
  renderSoundBtn();
  playSound("inc");          // a tiny blip when turning ON; silent when turning off
});

/* ---------- Cart maths ---------- */
// Total number of items = all quantities added together (not unique dishes)
function itemCount() {
  return Object.keys(cart).reduce(function (sum, id) { return sum + cart[id]; }, 0);
}

function getTotals() {
  const subtotal = Object.keys(cart).reduce(function (sum, id) {
    return sum + DISHES[id].price * cart[id];
  }, 0);
  const discount = couponApplied ? Math.round(subtotal * COUPON_PERCENT / 100) : 0;
  return { subtotal: subtotal, discount: discount, total: subtotal - discount };
}

function plural(n) { return n + (n === 1 ? " item" : " items"); }

// Cart message depends on size only, so it doesn't flicker on every click
function cartNote(count) {
  if (count === 0) { return "Your table is looking a little lonely."; }
  if (count <= 2)  { return "A very good start."; }
  if (count <= 4)  { return "Okay, now we're having a proper feast."; }
  return "Someone came hungry 👀";
}

// Change one dish's quantity. Everything on screen is redrawn from `cart`,
// so the menu cards, popular cards and cart can never disagree.
function changeQty(id, change) {
  cart[id] = (cart[id] || 0) + change;
  if (cart[id] <= 0) { delete cart[id]; }   // reaching 0 removes the dish
  update();
}

/* ---------- Elements ---------- */
const cartBar = $("cartBar");
const overlay = $("overlay");
const views = { cart: $("viewCart"), checkout: $("viewCheckout"), success: $("viewSuccess") };

/* ---------- Draw everything that depends on the cart ---------- */
function update() {
  saveState();
  renderBar();
  renderCart();
  renderCheckoutTotal();
  syncControls();
}

function renderBar() {
  const count = itemCount();
  $("navCount").textContent = count;
  if (count === 0) {
    cartBar.hidden = true;
    document.body.classList.remove("has-bar");
    return;
  }
  cartBar.hidden = false;
  document.body.classList.add("has-bar");
  $("barText").textContent = "🛍 " + plural(count) + " · " + money(getTotals().total);
}

// Make every Add / − 1 + control match the cart
function syncControls() {
  document.querySelectorAll(".ctl").forEach(function (ctl) {
    const qty = cart[ctl.dataset.id] || 0;
    ctl.querySelector(".add-btn").hidden = qty > 0;
    ctl.querySelector(".stepper").hidden = qty === 0;
    ctl.querySelector(".step-num").textContent = qty;
  });
}

function renderCart() {
  const ids = Object.keys(cart);
  const isEmpty = ids.length === 0;

  $("cartEmpty").hidden = !isEmpty;
  $("cartHeadInfo").hidden = isEmpty;
  $("cartList").hidden = isEmpty;
  $("couponBox").hidden = isEmpty;
  $("cartSummary").hidden = isEmpty;
  $("keepBrowsingBtn").hidden = isEmpty;

  const count = itemCount();
  $("cartCount").textContent = plural(count);
  $("cartNote").textContent = cartNote(count);

  $("cartList").innerHTML = ids.map(function (id) {
    const dish = DISHES[id];
    return (
      '<li class="cart-item">' +
        '<div class="cart-item-name">' + dotHtml(dish) + "<span>" + dish.name + "</span></div>" +
        '<div class="qty">' +
          '<button type="button" class="qty-btn" data-id="' + id + '" data-change="-1" aria-label="One less ' + dish.name + '">−</button>' +
          '<span class="qty-num" aria-label="Quantity">' + cart[id] + "</span>" +
          '<button type="button" class="qty-btn" data-id="' + id + '" data-change="1" aria-label="One more ' + dish.name + '">+</button>' +
        "</div>" +
        '<div class="cart-item-price">' + money(dish.price * cart[id]) + "</div>" +
      "</li>"
    );
  }).join("");

  const t = getTotals();
  $("subtotalValue").textContent = money(t.subtotal);
  $("discountRow").hidden = !couponApplied;
  $("discountValue").textContent = "− " + money(t.discount);
  $("totalValue").textContent = money(t.total);

  // coupon box: show either the form or the "applied" note
  $("couponForm").hidden = couponApplied;
  $("couponApplied").hidden = !couponApplied;
  if (couponApplied) {
    $("couponAppliedText").textContent =
      COUPON_CODE + " applied ✦ You just saved " + money(t.discount);
  }
}

function renderCheckoutTotal() {
  const t = getTotals();
  $("checkoutTotal").textContent = money(t.total);
  $("checkoutSaving").hidden = !couponApplied;
  $("checkoutSaving").textContent = COUPON_CODE + " applied ✦ saved " + money(t.discount);
}

/* ---------- Showing / hiding the cart panel ---------- */
let lastFocus = null;

function showView(name) {
  Object.keys(views).forEach(function (key) { views[key].hidden = key !== name; });
  const view = views[name];
  view.classList.remove("view-in");       // restart the little slide-in
  void view.offsetWidth;
  view.classList.add("view-in");
  $("sheet").scrollTop = 0;
}

function setNavActive(which) {
  $("navMenu").classList.toggle("active", which === "menu");
  $("navCart").classList.toggle("active", which === "cart");
}

function openCart(viewName) {
  if (overlay.hidden) { lastFocus = document.activeElement; }
  showView(viewName || "cart");
  overlay.hidden = false;
  document.body.classList.add("no-scroll");
  setNavActive("cart");
  $("closeBtn").focus();
}

function closeCart() {
  if (overlay.hidden) { return; }
  overlay.hidden = true;
  document.body.classList.remove("no-scroll");
  setNavActive("menu");
  if (lastFocus && lastFocus.focus) { lastFocus.focus(); }
}

function scrollBehavior() { return prefersReducedMotion() ? "auto" : "smooth"; }

/* ---------- Tiny add animations ---------- */
function restartClass(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

// "+1" floats up and a small category-flavoured sparkle appears:
// pizza wobbles, pasta twirls, tacos hop, drinks pop a bubble, desserts twinkle.
function spawnFx(ctl, dish) {
  if (prefersReducedMotion()) { return; }
  while (ctl.querySelectorAll(".plus-one, .fx").length > 4) {
    ctl.querySelector(".plus-one, .fx").remove();
  }
  const symbol = dish.cat === "sips" ? "○" : dish.cat === "sweet-things" ? "✦" : dish.emoji;
  const plus = document.createElement("span");
  plus.className = "plus-one";
  plus.textContent = "+1";
  const fx = document.createElement("span");
  fx.className = "fx fx-" + dish.cat;
  fx.textContent = symbol;
  ctl.appendChild(plus);
  ctl.appendChild(fx);
  setTimeout(function () { plus.remove(); fx.remove(); }, 700);
}

/* ---------- Add / − / + buttons (menu cards AND popular cards) ---------- */
document.addEventListener("click", function (event) {
  const btn = event.target.closest(".ctl button");
  if (!btn) { return; }
  const ctl = btn.closest(".ctl");
  const id = ctl.dataset.id;
  const act = btn.dataset.act;
  const dish = DISHES[id];

  if (act === "dec") {
    changeQty(id, -1);
    playSound("dec");
  } else {
    changeQty(id, 1);
    playSound(act === "add" ? "add" : "inc");
    spawnFx(ctl, dish);
  }

  // little pop on every control for this dish
  document.querySelectorAll('.ctl[data-id="' + id + '"]').forEach(function (c) {
    restartClass(c.querySelector(act === "dec" && !cart[id] ? ".add-btn" : ".stepper, .add-btn:not([hidden])"), "tap");
  });

  // keep keyboard focus on a visible button inside this control
  if (act === "add") { ctl.querySelector('[data-act="inc"]').focus(); }
  if (act === "dec" && !cart[id]) { ctl.querySelector(".add-btn").focus(); }

  // tiny bounce on the cart bar
  if (act !== "dec" && !prefersReducedMotion()) { restartClass(cartBar, "bump"); }
});

/* ---------- Popular cards: tap the name to jump to that dish ---------- */
menuEl.addEventListener("click", function (event) {
  const link = event.target.closest("[data-goto]");
  if (!link) { return; }
  const dishEl = $("dish-" + link.dataset.goto);
  if (!dishEl) { return; }
  dishEl.scrollIntoView({ behavior: scrollBehavior(), block: "center" });
  restartClass(dishEl, "flash");
});

/* ---------- Sticky category navigation ---------- */
let activeCat = "";

function setActiveCat(sectionId) {
  if (sectionId === activeCat) { return; }
  activeCat = sectionId;
  navInner.querySelectorAll(".cat-pill").forEach(function (pill) {
    const on = pill.dataset.target === sectionId;
    pill.classList.toggle("active", on);
    if (on) {
      pill.setAttribute("aria-current", "true");
      // keep the highlighted pill visible inside the scrolling bar
      navInner.scrollTo({
        left: pill.offsetLeft - (navInner.clientWidth - pill.offsetWidth) / 2,
        behavior: scrollBehavior(),
      });
    } else {
      pill.removeAttribute("aria-current");
    }
  });
}

navInner.addEventListener("click", function (event) {
  const pill = event.target.closest(".cat-pill");
  if (!pill) { return; }
  setActiveCat(pill.dataset.target);
  $(pill.dataset.target).scrollIntoView({ behavior: scrollBehavior(), block: "start" });
});

// Highlight the category currently being viewed: the last section whose top
// has scrolled up to the sticky bar (or the last one when the page ends).
(function watchCategories() {
  const sections = document.querySelectorAll(".category");

  function check() {
    const line = $("catNav").offsetHeight + 60;
    let current = "";
    sections.forEach(function (s) {
      if (s.getBoundingClientRect().top <= line) { current = s.id; }
    });
    const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    if (atBottom) { current = sections[sections.length - 1].id; }
    setActiveCat(current);
  }

  window.addEventListener("scroll", check, { passive: true });   // only 5 quick checks
  window.addEventListener("resize", check);
  check();
})();

/* ---------- Bottom navigation, cart bar and panel buttons ---------- */
$("navMenu").addEventListener("click", function () {
  closeCart();
  const top = menuEl.getBoundingClientRect().top + window.scrollY - $("catNav").offsetHeight - 8;
  window.scrollTo({ top: Math.max(0, top), behavior: scrollBehavior() });
});
$("navCart").addEventListener("click", function () { openCart("cart"); });
cartBar.addEventListener("click", function () { openCart("cart"); });

$("closeBtn").addEventListener("click", closeCart);
$("backToMenuBtn").addEventListener("click", closeCart);
$("keepBrowsingBtn").addEventListener("click", closeCart);
$("successDoneBtn").addEventListener("click", closeCart);
overlay.addEventListener("click", function (event) {
  if (event.target === overlay) { closeCart(); }      // click on the dim background
});
document.addEventListener("keydown", function (event) {
  if (event.key === "Escape" && !overlay.hidden) { closeCart(); }
});

$("cartList").addEventListener("click", function (event) {
  const btn = event.target.closest(".qty-btn");
  if (!btn) { return; }
  const change = Number(btn.dataset.change);
  changeQty(btn.dataset.id, change);
  playSound(change > 0 ? "inc" : "dec");
});

$("checkoutBtn").addEventListener("click", function () {
  clearErrors();
  showView("checkout");
});
$("backToCartBtn").addEventListener("click", function () { showView("cart"); });

/* ---------- Coupon ---------- */
$("couponForm").addEventListener("submit", function (event) {
  event.preventDefault();
  const typed = $("couponInput").value.trim().toUpperCase();
  const msg = $("couponMsg");

  if (typed === COUPON_CODE) {
    couponApplied = true;
    msg.textContent = "";
    $("couponInput").value = "";
    update();
    playSound("coupon");
  } else {
    msg.textContent = "Hmm... that code didn't make the guest list.";
  }
});
$("couponInput").addEventListener("input", function () { $("couponMsg").textContent = ""; });

$("removeCouponBtn").addEventListener("click", function () {
  couponApplied = false;
  update();
});

/* ---------- Checkout form + validation ---------- */
const form = $("checkoutForm");

function setError(id, message) { $(id).textContent = message; }

function clearErrors() {
  ["cartError", "nameError", "phoneError", "addressError"].forEach(function (id) { setError(id, ""); });
}

// clear a field's message as soon as the person starts fixing it
[["name", "nameError"], ["phone", "phoneError"], ["address", "addressError"]].forEach(function (pair) {
  $(pair[0]).addEventListener("input", function () { setError(pair[1], ""); });
});

form.addEventListener("submit", function (event) {
  event.preventDefault();
  clearErrors();
  let ok = true;

  // Rule 1: empty cart
  if (itemCount() === 0) {
    setError("cartError", "Your cart is feeling a little empty. Add something delicious first ✦");
    ok = false;
  }
  // Rule 2: name
  if ($("name").value.trim() === "") {
    setError("nameError", "We need a name for this little feast ✦");
    ok = false;
  }
  // Rule 3: phone must be exactly 10 digits
  if (!/^[0-9]{10}$/.test($("phone").value.trim())) {
    setError("phoneError", "That phone number needs exactly 10 digits.");
    ok = false;
  }
  // Rule 4: address
  if ($("address").value.trim() === "") {
    setError("addressError", "Tell us where the good stuff is going ✦");
    ok = false;
  }

  if (!ok) { return; }
  placeOrder();
});

/* ---------- Placing the order + celebration ---------- */
function placeOrder() {
  const total = getTotals().total;
  const payment = form.elements.payment.value;

  // remember what was ordered (for the celebration), before we empty the cart
  const ids = Object.keys(cart);
  const hasPizza = ids.some(function (id) { return DISHES[id].cat === "pizza"; });
  const icons = [];
  ids.forEach(function (id) {
    if (icons.indexOf(DISHES[id].emoji) === -1 && icons.length < 4) { icons.push(DISHES[id].emoji); }
  });

  $("successTotal").textContent = money(total);
  $("successPayment").textContent =
    payment === "upi" ? "Pay by UPI when it arrives" : "Pay with cash when it arrives";

  // empty the cart and coupon, clear the form
  cart = {};
  couponApplied = false;
  form.reset();
  update();

  showView("success");
  playSound("order");
  celebrate(hasPizza, icons);
}

function celebrate(hasPizza, icons) {
  const view = $("viewSuccess");
  view.classList.remove("play");
  void view.offsetWidth;                 // restart all the animations
  $("pizzaDrop").hidden = !hasPizza;     // pizza from the sky 🍕
  $("pizzaLine").hidden = !hasPizza;
  $("foodRow").innerHTML = icons.map(function (icon, i) {
    return '<span style="animation-delay:' + (0.35 + i * 0.12) + 's">' + icon + "</span>";
  }).join("");
  view.classList.add("play");

  // a handful of tiny confetti pieces (skipped for reduced motion)
  const layer = $("confettiLayer");
  layer.innerHTML = "";
  if (prefersReducedMotion()) { return; }
  const colors = ["#E85D4A", "#8FAF8B", "#F6D77A", "#F4C6B8"];
  for (let i = 0; i < 14; i++) {
    const bit = document.createElement("span");
    bit.className = "confetti-bit";
    bit.style.left = (Math.random() * 100) + "%";
    bit.style.background = colors[i % colors.length];
    bit.style.animationDelay = (0.2 + Math.random() * 0.5) + "s";
    bit.style.setProperty("--drift", (Math.random() * 80 - 40) + "px");
    layer.appendChild(bit);
  }
  setTimeout(function () { layer.innerHTML = ""; }, 2600);
}

/* ---------- Optional voice: "Hear the good news" ---------- */
const canSpeak = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
$("speakBtn").hidden = !canSpeak;       // hidden if the browser can't speak

$("speakBtn").addEventListener("click", function () {
  try {
    window.speechSynthesis.cancel();
    const line = new SpeechSynthesisUtterance("Your Casa Luma order is officially on its way.");
    line.rate = 1;
    line.pitch = 1.1;
    line.volume = 0.9;
    window.speechSynthesis.speak(line);
  } catch (e) { /* no voice available: nothing happens */ }
});

/* ---------- Secret: catch the ravioli 🥟 ---------- */
// It hops somewhere new each time you click it. Catch it 3 times!
const raviEl = $("ravioli");
const RAVIOLI_SPOTS = [[8, 3.2], [80, 5.2], [16, 6.6], [68, 1.4], [44, 6.9], [88, 2.4]];
let raviSpot = 0;
let raviCaught = 0;
let toastTimer = null;

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.hidden = false;
  restartClass(toast, "show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { toast.hidden = true; }, 3000);
}

function moveRavioli(index) {
  raviSpot = index;
  raviEl.style.left = RAVIOLI_SPOTS[index][0] + "%";
  raviEl.style.top = RAVIOLI_SPOTS[index][1] + "rem";
}

raviEl.addEventListener("click", function () {
  raviCaught++;
  restartClass(raviEl, "caught");
  // hop to a different spot
  moveRavioli((raviSpot + 1 + Math.floor(Math.random() * (RAVIOLI_SPOTS.length - 1))) % RAVIOLI_SPOTS.length);
  if (raviCaught >= 3) {
    raviCaught = 0;
    showToast("Okay, you found the secret sauce ✦");
    playSound("coupon");
  }
});

/* ---------- Go! ---------- */
loadState();
renderSoundBtn();
moveRavioli(0);
update();
