/* Atasever Ticaret — küçük yardımcı betik (kütüphane yok). */
(function () {
  "use strict";

  /* ---- Ayarlar ----
     3D tur: Google Haritalar'da tura girip Paylaş → "Harita yerleştir" ile
     alınan <iframe> kodundaki src adresini aşağıya yapıştırın. Boş kalırsa
     "3D turu başlat" düğmesi turu Google Haritalar'da yeni sekmede açar. */
  var TOUR_EMBED_URL = "";

  // Çalışma saatleri (ISO gün: 1 = Pazartesi … 7 = Pazar), dakika cinsinden.
  var HOURS = {
    1: [540, 1140],
    2: [540, 1140],
    3: [540, 1140],
    4: [540, 1140],
    5: [540, 1140],
    6: [540, 1140],
    7: null
  };
  var DAY_NAMES = ["", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];

  function istanbulNow() {
    var parts = {};
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Istanbul",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    })
      .formatToParts(new Date())
      .forEach(function (p) {
        parts[p.type] = p.value;
      });
    var map = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
    return { day: map[parts.weekday], minutes: Number(parts.hour) * 60 + Number(parts.minute) };
  }

  function hhmm(min) {
    var h = Math.floor(min / 60), m = min % 60;
    return (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m;
  }

  function nextOpening(now) {
    for (var i = 0; i < 8; i++) {
      var d = ((now.day - 1 + i) % 7) + 1;
      var h = HOURS[d];
      if (!h) continue;
      if (i === 0 && now.minutes >= h[0]) continue;
      if (i === 0) return "bugün " + hhmm(h[0]);
      if (i === 1) return "yarın " + hhmm(h[0]);
      return DAY_NAMES[d] + " " + hhmm(h[0]);
    }
    return "";
  }

  function updateStatus() {
    var now = istanbulNow();
    var h = HOURS[now.day];
    var open = !!h && now.minutes >= h[0] && now.minutes < h[1];
    var word = open ? "açık" : "kapalı";
    var detail = open ? hhmm(h[1]) + "'a kadar" : nextOpening(now) + "'da açılır";
    // Geniş ekranda "Şu an açık", dar ekranda yalnızca "Açık"
    var html =
      "<span>" +
      '<span class="status-long">Şu an ' + word + "</span>" +
      '<span class="status-short">' + word.charAt(0).toUpperCase() + word.slice(1) + "</span> · " + detail +
      "</span>";

    document.querySelectorAll("[data-status]").forEach(function (el) {
      el.innerHTML = html;
      el.classList.toggle("is-open", open);
      el.classList.toggle("is-closed", !open);
    });

    var doorText = document.querySelector("[data-door-text]");
    var doorFrame = document.querySelector("[data-door-frame]");
    if (doorText && doorFrame) {
      var color = open ? "#1f8a4c" : "#b31f24";
      doorText.textContent = open ? "AÇIK" : "KAPALI";
      doorText.setAttribute("fill", color);
      doorFrame.setAttribute("stroke", color);
    }

    document.querySelectorAll(".hours tr[data-day]").forEach(function (tr) {
      tr.classList.toggle("today", Number(tr.getAttribute("data-day")) === now.day);
    });
  }

  updateStatus();
  setInterval(updateStatus, 60 * 1000);

  /* ---- Mobil menü ---- */
  var toggle = document.querySelector(".menu-toggle");
  var menu = document.getElementById("menu");
  if (toggle && menu) {
    toggle.addEventListener("click", function () {
      var open = menu.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Menüyü kapat" : "Menüyü aç");
    });
    menu.addEventListener("click", function (e) {
      if (e.target.closest("a")) {
        menu.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  /* ---- 3D tur ---- */
  var tour = document.querySelector("[data-tour]");
  var cover = document.querySelector("[data-tour-cover]");
  if (TOUR_EMBED_URL && tour && cover) {
    cover.addEventListener("click", function (e) {
      e.preventDefault();
      var frame = document.createElement("iframe");
      frame.src = TOUR_EMBED_URL;
      frame.title = "Atasever Ticaret mağaza 3D turu";
      frame.allow = "fullscreen";
      frame.setAttribute("allowfullscreen", "");
      frame.referrerPolicy = "no-referrer-when-downgrade";
      tour.appendChild(frame);
      cover.remove();
    });
  }

  /* ---- Yıl ---- */
  document.querySelectorAll("[data-year]").forEach(function (el) {
    el.textContent = String(new Date().getFullYear());
  });
})();
