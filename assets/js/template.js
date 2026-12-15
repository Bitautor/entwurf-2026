(() => {
  "use strict";

  const root = document.documentElement;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if ("IntersectionObserver" in window && !reduceMotion) root.classList.add("js");

  const langButtons = document.querySelectorAll("[data-lang-btn]");
  const menuBtn = document.querySelector(".menu-btn");
  const menu = document.querySelector(".mobile-menu");
  const variantButtons = document.querySelectorAll("[data-variant-btn]");
  const variantSwitch = document.querySelector(".variant-switch");
  const titleEl = document.querySelector("title");
  const metaDesc = document.querySelector('meta[name="description"]');
  const langStatus = document.querySelector("[data-lang-status]");
  const variantStatus = document.querySelector("[data-variant-status]");
  const header = document.querySelector(".site-header");

  const isEn = () => root.lang === "en";

  /* ---------- Language ---------- */
  function translateAria() {
    const en = isEn();
    document.querySelectorAll("[data-aria-de]").forEach((el) => {
      const value = en ? el.dataset.ariaEn : el.dataset.ariaDe;
      if (value) el.setAttribute("aria-label", value);
    });
    document.querySelectorAll("[data-alt-de]").forEach((el) => {
      const value = en ? el.dataset.altEn : el.dataset.altDe;
      if (value) el.setAttribute("alt", value);
    });
  }

  function menuLabel() {
    if (!menuBtn) return;
    const open = menuBtn.getAttribute("aria-expanded") === "true";
    if (isEn()) menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    else menuBtn.setAttribute("aria-label", open ? "Menü schließen" : "Menü öffnen");
  }

  function setLang(lang, persist = true) {
    root.lang = lang;
    langButtons.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.langBtn === lang));
    });
    if (titleEl && titleEl.dataset[lang]) document.title = titleEl.dataset[lang];
    if (metaDesc && metaDesc.dataset[lang]) metaDesc.setAttribute("content", metaDesc.dataset[lang]);
    translateAria();
    menuLabel();
    if (variantButtons.length) applyVariant(root.dataset.variant || "a", false);
    if (langStatus) langStatus.textContent = lang === "en" ? "Language: English" : "Sprache: Deutsch";
    if (persist) {
      try { localStorage.setItem("k10-lang", lang); } catch (e) {}
    }
  }

  langButtons.forEach((btn) => {
    btn.addEventListener("click", () => setLang(btn.dataset.langBtn));
  });

  try {
    const saved = localStorage.getItem("k10-lang");
    if (saved === "de" || saved === "en") setLang(saved, false);
  } catch (e) {}

  /* ---------- Header state ---------- */
  function onScrollHeader() {
    if (header) header.classList.toggle("is-scrolled", window.scrollY > 8);
  }
  onScrollHeader();
  window.addEventListener("scroll", onScrollHeader, { passive: true });

  /* ---------- Mobile menu ---------- */
  let menuWasOpen = false;

  function inertTargets() {
    return [document.querySelector("#main"), document.querySelector(".site-footer"), variantSwitch].filter(Boolean);
  }

  function setInert(on) {
    inertTargets().forEach((el) => {
      if (on) el.setAttribute("inert", "");
      else el.removeAttribute("inert");
    });
  }

  function menuItems() {
    if (!menu || !menuBtn) return [];
    return [menuBtn, ...menu.querySelectorAll("a, button")].filter(
      (el) => el.getClientRects().length > 0
    );
  }

  function setMenu(open, restoreFocus = true) {
    if (!menuBtn || !menu) return;
    menuBtn.setAttribute("aria-expanded", String(open));
    menu.classList.toggle("is-open", open);
    document.body.classList.toggle("no-scroll", open);
    menuLabel();
    setInert(open);
    if (open) {
      menuWasOpen = true;
      window.setTimeout(() => {
        const first = menu.querySelector("a, button");
        if (first) first.focus({ preventScroll: true });
      }, 90);
    } else if (menuWasOpen) {
      menuWasOpen = false;
      if (restoreFocus) menuBtn.focus({ preventScroll: true });
    }
  }

  menuBtn?.addEventListener("click", () => {
    setMenu(menuBtn.getAttribute("aria-expanded") !== "true");
  });

  menu?.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      const fromMenu = menu.classList.contains("is-open");
      setMenu(false, false);
      if (!fromMenu) return;
      const hash = link.getAttribute("href") || "";
      if (hash.startsWith("#")) {
        window.setTimeout(() => {
          const target = document.getElementById(hash.slice(1));
          if (target) {
            target.setAttribute("tabindex", "-1");
            target.focus({ preventScroll: true });
          }
        }, 90);
      }
    });
  });

  document.addEventListener("keydown", (event) => {
    if (!menu?.classList.contains("is-open")) return;
    if (event.key === "Escape") {
      event.preventDefault();
      setMenu(false);
      return;
    }
    if (event.key !== "Tab") return;
    const items = menuItems();
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !items.includes(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !items.includes(active))) {
      event.preventDefault();
      first.focus();
    }
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 900 && menu?.classList.contains("is-open")) setMenu(false, false);
  });

  /* ---------- Reveal on scroll ---------- */
  const revealItems = document.querySelectorAll(".reveal");
  revealItems.forEach((el) => {
    if (el.getBoundingClientRect().top < window.innerHeight) el.classList.add("is-in");
  });
  if ("IntersectionObserver" in window && !reduceMotion) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            observer.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
    );
    revealItems.forEach((el) => observer.observe(el));
  } else {
    revealItems.forEach((el) => el.classList.add("is-in"));
  }

  /* ---------- Variant switch ---------- */
  const variantNames = {
    a: ["Referenz", "Reference"],
    b: ["Klarheit", "Clarity"],
    c: ["Signatur", "Signature"],
  };

  function applyVariant(value, persist = true) {
    const variant = ["a", "b", "c"].includes(value) ? value : "a";
    root.dataset.variant = variant;
    variantButtons.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.variantBtn === variant));
      const label = isEn() ? btn.dataset.ariaEn : btn.dataset.ariaDe;
      if (label) btn.setAttribute("aria-label", label);
    });
    if (variantStatus) {
      const idx = isEn() ? 1 : 0;
      variantStatus.textContent =
        (isEn() ? "Variant " : "Variante ") +
        variant.toUpperCase() +
        " – " +
        variantNames[variant][idx];
    }
    if (persist) {
      try { localStorage.setItem("entwurf-variante", variant); } catch (e) {}
    }
  }

  variantButtons.forEach((btn) => {
    btn.addEventListener("click", () => applyVariant(btn.dataset.variantBtn));
  });

  if (variantButtons.length) {
    applyVariant(root.dataset.variant || "a", false);
    document.body.classList.add("has-variant-switch");
  }

  /* Tuck the floating switcher while reading downwards */
  let lastY = window.scrollY;
  function updateTuck() {
    if (!variantSwitch) return;
    const y = window.scrollY;
    const nearBottom = y + window.innerHeight >= root.scrollHeight - 160;
    if (y < 140) {
      variantSwitch.classList.remove("is-tucked");
      variantSwitch.inert = false;
    } else if (y > lastY + 4 && !nearBottom) {
      variantSwitch.classList.add("is-tucked");
      variantSwitch.inert = true;
    } else if (y < lastY - 4 || nearBottom) {
      variantSwitch.classList.remove("is-tucked");
      variantSwitch.inert = false;
    }
    lastY = y;
  }
  window.addEventListener("scroll", updateTuck, { passive: true });

  /* ---------- Open target accordion from hash or card link ---------- */
  function openDetailById(id, moveFocus) {
    if (!id) return;
    let target = null;
    try { target = document.getElementById(id); } catch (e) { return; }
    if (!target || target.tagName !== "DETAILS") return;
    target.open = true;
    if (moveFocus) {
      const summary = target.querySelector("summary");
      if (summary) {
        summary.setAttribute("tabindex", "-1");
        window.setTimeout(() => summary.focus({ preventScroll: true }), 40);
      }
    }
  }

  document.addEventListener("click", (event) => {
    const link = event.target.closest ? event.target.closest('a[href^="#"]') : null;
    if (!link) return;
    const id = (link.getAttribute("href") || "").slice(1);
    if (id) openDetailById(id, true);
  });

  function openHashDetail() {
    if (!location.hash || location.hash === "#") return;
    openDetailById(location.hash.slice(1), false);
  }
  window.addEventListener("hashchange", openHashDetail);
  openHashDetail();

  /* ---------- Year ---------- */
  document.querySelectorAll("[data-year]").forEach((el) => {
    el.textContent = String(new Date().getFullYear());
  });
})();
