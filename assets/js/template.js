(() => {
  "use strict";

  const root = document.documentElement;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Language ---------- */
  const langButtons = document.querySelectorAll("[data-lang-btn]");
  const meta = {
    de: document.querySelector('meta[name="description"]')?.dataset.de,
    en: document.querySelector('meta[name="description"]')?.dataset.en,
  };

  function setLang(lang, persist = true) {
    root.lang = lang;
    langButtons.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.langBtn === lang));
    });
    if (meta[lang]) {
      const tag = document.querySelector('meta[name="description"]');
      if (tag) tag.setAttribute("content", meta[lang]);
    }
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
  const header = document.querySelector(".site-header");
  const onScroll = () => {
    if (!header) return;
    header.classList.toggle("is-scrolled", window.scrollY > 8);
  };
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  /* ---------- Mobile menu ---------- */
  const toggle = document.querySelector(".menu-btn");
  const menu = document.querySelector(".mobile-menu");

  function setMenu(open) {
    if (!toggle || !menu) return;
    toggle.setAttribute("aria-expanded", String(open));
    menu.classList.toggle("is-open", open);
    document.body.classList.toggle("no-scroll", open);
    if (open) {
      menu.querySelector("a")?.focus({ preventScroll: true });
    } else {
      toggle.focus({ preventScroll: true });
    }
  }

  toggle?.addEventListener("click", () => {
    setMenu(toggle.getAttribute("aria-expanded") !== "true");
  });

  menu?.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => setMenu(false));
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && menu?.classList.contains("is-open")) {
      setMenu(false);
    }
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 900 && menu?.classList.contains("is-open")) {
      setMenu(false);
    }
  });

  /* ---------- Reveal on scroll ---------- */
  const revealItems = document.querySelectorAll(".reveal");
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

  /* ---------- Accordion: one open per pillar ---------- */
  document.querySelectorAll("[data-accordion]").forEach((group) => {
    const items = group.querySelectorAll("details");
    items.forEach((item) => {
      item.addEventListener("toggle", () => {
        if (!item.open) return;
        items.forEach((other) => {
          if (other !== item) other.open = false;
        });
      });
    });
  });


  /* ---------- Variant switch ---------- */
  const variantButtons = document.querySelectorAll("[data-variant-btn]");

  function applyVariant(value, persist = true) {
    const allowed = ["a", "b", "c"];
    const variant = allowed.includes(value) ? value : "a";
    root.dataset.variant = variant;
    variantButtons.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.variantBtn === variant));
    });
    if (persist) {
      try { localStorage.setItem("entwurf-variante", variant); } catch (e) {}
    }
  }

  variantButtons.forEach((btn) => {
    btn.addEventListener("click", () => applyVariant(btn.dataset.variantBtn));
  });

  if (variantButtons.length) {
    applyVariant(root.dataset.variant || "a", false);
  }

  /* ---------- Open target accordion from hash ---------- */
  function openHashDetail() {
    try {
      if (!location.hash || location.hash === "#") return;
      const target = document.querySelector(location.hash);
      if (target && target.tagName === "DETAILS") target.open = true;
    } catch (e) {}
  }
  window.addEventListener("hashchange", openHashDetail);
  openHashDetail();
  /* ---------- Year ---------- */
  document.querySelectorAll("[data-year]").forEach((el) => {
    el.textContent = String(new Date().getFullYear());
  });
})();
