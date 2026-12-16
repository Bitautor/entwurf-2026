(() => {
  "use strict";

  const root = document.documentElement;
  root.classList.add("has-js");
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
  const compactQuery = window.matchMedia("(max-width: 900px)");
  const variantNames = {
    a: ["Referenz", "Reference"],
    b: ["Klarheit", "Clarity"],
    c: ["Signatur", "Signature"],
  };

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
    const lock = document.querySelector(".session-lock");
    if (lock) {
      const label = en ? lock.dataset.ariaEn || "Lock session" : lock.dataset.ariaDe || "Sitzung sperren";
      lock.setAttribute("aria-label", label);
      lock.setAttribute("title", label);
    }
  }

  function menuLabel() {
    if (!menuBtn) return;
    const open = menuBtn.getAttribute("aria-expanded") === "true";
    if (isEn()) menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    else menuBtn.setAttribute("aria-label", open ? "Menü schließen" : "Menü öffnen");
  }

  function scrollAnchor() {
    if (document.readyState === "loading") return null;
    const candidates = document.querySelectorAll("main section[id], main details[id], main .card, main .proposal, main .variant-card");
    for (const el of candidates) {
      const r = el.getBoundingClientRect();
      if (r.bottom > 130 && r.top < window.innerHeight) return el;
    }
    return null;
  }

  function setLang(lang, persist = true) {
    const anchor = scrollAnchor();
    const before = anchor ? anchor.getBoundingClientRect().top : 0;
    root.lang = lang === "en" ? "en" : "de";
    langButtons.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.langBtn === root.lang));
    });
    if (titleEl && titleEl.dataset[root.lang]) document.title = titleEl.dataset[root.lang];
    if (metaDesc && metaDesc.dataset[root.lang]) metaDesc.setAttribute("content", metaDesc.dataset[root.lang]);
    translateAria();
    menuLabel();
    if (variantButtons.length) applyVariant(root.dataset.variant || "a", false);
    if (langStatus) langStatus.textContent = root.lang === "en" ? "Language: English" : "Sprache: Deutsch";
    if (anchor) {
      const delta = anchor.getBoundingClientRect().top - before;
      if (Math.abs(delta) > 1) window.scrollBy({ top: delta, left: 0, behavior: "instant" });
    }
    if (persist) {
      try { localStorage.setItem("entwurf-lang", root.lang); } catch (e) {}
    }
  }

  langButtons.forEach((btn) => {
    btn.addEventListener("click", () => setLang(btn.dataset.langBtn));
  });

  let savedLang = null;
  try { savedLang = localStorage.getItem("entwurf-lang"); } catch (e) {}
  setLang(savedLang === "en" || savedLang === "de" ? savedLang : "de", false);

  /* ---------- Mobile menu ---------- */
  let menuWasOpen = false;
  let menuFocusTimer = 0;

  function inertTargets() {
    return [
      document.querySelector("#main"),
      document.querySelector(".site-footer"),
      variantSwitch,
      document.querySelector(".site-header .wordmark"),
      document.querySelector(".skip-link"),
      document.querySelector(".session-lock"),
    ].filter(Boolean);
  }

  function setInert(on) {
    inertTargets().forEach((el) => {
      if (on) el.setAttribute("inert", "");
      else el.removeAttribute("inert");
    });
  }

  function menuItems() {
    if (!menu || !menuBtn) return [];
    return [menuBtn, ...menu.querySelectorAll("a, button")].filter((el) => el.getClientRects().length > 0);
  }

  function setMenu(open, restoreFocus = true) {
    if (!menuBtn || !menu) return;
    window.clearTimeout(menuFocusTimer);
    menuBtn.setAttribute("aria-expanded", String(open));
    menu.classList.toggle("is-open", open);
    document.body.classList.toggle("no-scroll", open);
    menuLabel();
    setInert(open);
    if (open) {
      menuWasOpen = true;
      menuFocusTimer = window.setTimeout(() => {
        if (!menu.classList.contains("is-open")) return;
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
          if (!target) return;
          if (target.tagName === "DETAILS") openDetailById(hash.slice(1), true);
          else {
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
    if (window.innerWidth > 900 && menu?.classList.contains("is-open")) {
      const hadFocus = menu.contains(document.activeElement);
      setMenu(false, false);
      if (hadFocus) menuBtn?.focus({ preventScroll: true });
    }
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
        (isEn() ? "Variant " : "Variante ") + variant.toUpperCase() + " – " + variantNames[variant][idx];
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

  /* Tuck floating controls while reading downwards */
  let lastY = window.scrollY;
  let tuckPausedUntil = 0;

  function updateTuck(force) {
    if (!variantSwitch && !document.querySelector(".session-lock")) return;
    const y = window.scrollY;
    const vh = window.innerHeight;
    const nearBottom = y + vh >= root.scrollHeight - 160;
    const active = document.activeElement;
    const focused = !!active && !!variantSwitch && variantSwitch.contains(active) && !!active.matches && active.matches(":focus-visible");
    const compact = compactQuery.matches;
    let show;
    if (focused) show = true;
    else if (nearBottom) show = true;
    else if (performance.now() < tuckPausedUntil && !force) show = !variantSwitch?.classList.contains("is-tucked");
    else if (y < 140) show = !compact;
    else if (y < lastY - 4) show = true;
    else if (y > lastY + 4) show = false;
    else show = !variantSwitch?.classList.contains("is-tucked");
    if (variantSwitch) {
      variantSwitch.classList.toggle("is-tucked", !show);
      variantSwitch.inert = !show;
    }
    const lock = document.querySelector(".session-lock");
    if (lock) {
      lock.classList.toggle("is-tucked", !show);
      lock.inert = !show;
    }
    lastY = y;
  }

  function pauseTuck(ms) {
    tuckPausedUntil = performance.now() + ms;
    window.setTimeout(() => { lastY = window.scrollY; updateTuck(true); }, ms + 30);
  }

  variantSwitch?.addEventListener("focusin", () => {
    variantSwitch.classList.remove("is-tucked");
    variantSwitch.inert = false;
  });
  window.addEventListener("scroll", () => {
    window.requestAnimationFrame(() => updateTuck(false));
  }, { passive: true });
  window.addEventListener("resize", () => { lastY = window.scrollY; updateTuck(true); });
  window.addEventListener("entwurf:revealed", () => { lastY = window.scrollY; updateTuck(true); });

  updateTuck(true);

  /* ---------- Header state ---------- */
  function onScrollHeader() {
    if (header) header.classList.toggle("is-scrolled", window.scrollY > 8);
  }
  onScrollHeader();
  window.addEventListener("scroll", onScrollHeader, { passive: true });

  /* ---------- Open target accordion from hash or card link ---------- */
  const detailEls = document.querySelectorAll(".detail details");
  detailEls.forEach((d) => {
    d.addEventListener("toggle", () => {
      if (!d.open || window.innerWidth > 900) return;
      detailEls.forEach((other) => {
        if (other !== d && other.open) other.open = false;
      });
    });
  });

  function openDetailById(id, moveFocus) {
    if (!id) return;
    let target = null;
    try { target = document.getElementById(id); } catch (e) { return; }
    if (!target || target.tagName !== "DETAILS") return;
    target.open = true;
    if (window.innerWidth <= 900) {
      detailEls.forEach((other) => {
        if (other !== target && other.open) other.open = false;
      });
    }
    if (moveFocus) {
      const summary = target.querySelector("summary");
      if (summary) window.setTimeout(() => summary.focus({ preventScroll: true }), 40);
    }
  }

  document.addEventListener("click", (event) => {
    const link = event.target.closest ? event.target.closest('a[href^="#"]') : null;
    if (!link) return;
    pauseTuck(950);
    const id = (link.getAttribute("href") || "").slice(1);
    if (id) openDetailById(id, true);
  });

  function openHashDetail() {
    if (!location.hash || location.hash === "#") return;
    pauseTuck(950);
    openDetailById(location.hash.slice(1), false);
  }
  window.addEventListener("hashchange", openHashDetail);
  openHashDetail();

  /* ---------- Year ---------- */
  document.querySelectorAll("[data-year]").forEach((el) => {
    el.textContent = String(new Date().getFullYear());
  });
})();
