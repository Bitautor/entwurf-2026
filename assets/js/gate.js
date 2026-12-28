(() => {
  "use strict";

  const root = document.documentElement;
  const page = root.dataset.page || "index";
  const STORAGE_KEY = "entwurf-key-v1";
  const VERSION = "11";
  const scriptEl = document.currentScript;
  const BASE = scriptEl && scriptEl.src ? new URL("../../", scriptEl.src).href : "./";
  const DATA_URL = BASE + "data/p-" + encodeURIComponent(page) + ".json?v=" + VERSION;

  const gate = document.getElementById("gate");
  const statusEl = document.getElementById("gate-status");
  const form = document.getElementById("gate-form");
  const input = document.getElementById("gate-password");
  const submit = document.getElementById("gate-submit");
  const errorBox = document.getElementById("gate-error");
  const errorItems = errorBox ? Array.from(errorBox.querySelectorAll("[data-error]")) : [];
  const retryBtn = document.getElementById("gate-retry");
  const content = document.getElementById("site-content");
  const gateLangButtons = document.querySelectorAll("[data-gate-lang]");
  const metaDescription = document.querySelector('meta[name="description"]');
  const titleEl = document.querySelector("title");

  let payloadPromise = null;
  let pending = false;
  let revealed = false;
  let lastPassword = "";

  /* ---------- Gate language ---------- */
  function readSavedLang() {
    try {
      const saved = localStorage.getItem("entwurf-lang");
      return saved === "en" ? "en" : "de";
    } catch (e) {
      return "de";
    }
  }

  function setGateLang(lang, persist) {
    root.lang = lang === "en" ? "en" : "de";
    if (input) input.placeholder = root.lang === "en" ? "Enter password" : "Passwort eingeben";
    gateLangButtons.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.gateLang === root.lang));
    });
    if (persist) {
      try { localStorage.setItem("entwurf-lang", root.lang); } catch (e) {}
    }
  }

  setGateLang(readSavedLang(), false);
  gateLangButtons.forEach((btn) => {
    btn.addEventListener("click", () => setGateLang(btn.dataset.gateLang, true));
  });

  /* ---------- Helpers ---------- */
  const b64ToBuf = (value) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
  const bufToB64 = (buffer) => btoa(String.fromCharCode(...new Uint8Array(buffer)));
  const currentLang = () => (root.lang === "en" ? "en" : "de");

  function getPayload() {
    if (!payloadPromise) {
      payloadPromise = fetch(DATA_URL)
        .then((response) => {
          if (!response.ok) throw new Error("http-" + response.status);
          return response.json();
        })
        .catch((error) => {
          payloadPromise = null;
          throw error;
        });
    }
    return payloadPromise;
  }

  async function deriveKey(password, salt, iterations) {
    const material = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(password),
      "PBKDF2",
      false,
      ["deriveKey"]
    );
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
      material,
      { name: "AES-GCM", length: 256 },
      true,
      ["decrypt"]
    );
  }

  function iterationCount(payload) {
    const n = Number(payload.iterations);
    return Number.isFinite(n) && n >= 100000 && n <= 5000000 ? Math.floor(n) : 600000;
  }

  async function decryptPage(key, payload) {
    if (!payload || payload.v !== 1) throw new Error("payload-version");
    if (!payload.iv || !payload.data) throw new Error("payload-format");
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: b64ToBuf(payload.iv) },
      key,
      b64ToBuf(payload.data)
    );
    const parsed = JSON.parse(new TextDecoder().decode(plain));
    const data = parsed.pages ? parsed.pages[page] || parsed.pages.index : parsed;
    if (!data || typeof data.body !== "string") throw new Error("payload-empty");
    return data;
  }

  /* ---------- UI state ---------- */
  function setBusy(on) {
    pending = on;
    if (submit) {
      submit.disabled = on;
      submit.classList.toggle("is-busy", on);
    }
    if (form) {
      form.classList.toggle("is-busy", on);
      form.setAttribute("aria-busy", String(on));
    }
    if (gate) gate.classList.toggle("is-busy", on);
    if (statusEl) {
      const lang = currentLang();
      statusEl.textContent = on ? (lang === "en" ? "Checking password…" : "Passwort wird geprüft…") : "";
    }
  }

  function hideErrors() {
    errorItems.forEach((el) => { el.hidden = true; });
    if (errorBox) errorBox.hidden = true;
    if (input) input.removeAttribute("aria-invalid");
    if (retryBtn) retryBtn.hidden = true;
  }

  function showError(type) {
    const valid = ["empty", "auth", "load"].includes(type) ? type : "load";
    errorItems.forEach((el) => { el.hidden = el.dataset.error !== valid; });
    if (errorBox) errorBox.hidden = false;
    if (input) {
      if (valid === "empty" || valid === "auth") {
        input.setAttribute("aria-invalid", "true");
        if (gate && !gate.contains(document.activeElement)) input.focus({ preventScroll: true });
        else if (gate) input.focus({ preventScroll: true });
        input.select();
      } else {
        input.removeAttribute("aria-invalid");
      }
    }
    if (retryBtn) retryBtn.hidden = valid !== "load";
    window.requestAnimationFrame(() => {
      const target = (retryBtn && !retryBtn.hidden) ? retryBtn : errorBox;
      if (target && !target.hidden) target.scrollIntoView({ block: "nearest", behavior: "instant" });
    });
  }

  /* ---------- Lock button ---------- */
  function ensureLock(lang) {
    if (document.querySelector(".session-lock")) return;
    const lock = document.createElement("button");
    lock.type = "button";
    lock.className = "session-lock";
    lock.dataset.ariaDe = "Sitzung sperren";
    lock.dataset.ariaEn = "Lock session";
    const label = lang === "en" ? "Lock session" : "Sitzung sperren";
    lock.setAttribute("aria-label", label);
    lock.setAttribute("title", label);
    lock.innerHTML =
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
    lock.addEventListener("click", () => {
      try { sessionStorage.removeItem(STORAGE_KEY); } catch (e) {}
      location.reload();
    });
    document.body.appendChild(lock);
    document.body.classList.add("has-session-lock");
  }

  /* ---------- Reveal ---------- */
  function jumpInstant() {
    if (!location.hash || location.hash === "#") return;
    let target = null;
    try { target = document.getElementById(location.hash.slice(1)); } catch (e) { return; }
    if (!target) return;
    if (target.tagName === "DETAILS") target.open = true;
    const prev = root.style.scrollBehavior;
    root.style.scrollBehavior = "auto";
    target.scrollIntoView({ block: "start" });
    root.style.scrollBehavior = prev;
  }

  function reveal(data) {
    if (revealed) return;
    revealed = true;
    const lang = currentLang();
    const titles = data.titles || {};
    const descs = data.descs || {};
    const finalTitle = titles[lang] || titles.de || "Geschützter Entwurf";
    const finalDesc = descs[lang] || descs.de || "";
    if (titleEl) {
      titleEl.dataset.de = titles.de || finalTitle;
      titleEl.dataset.en = titles.en || titles.de || finalTitle;
      titleEl.textContent = finalTitle;
    }
    if (metaDescription) {
      metaDescription.dataset.de = descs.de || finalDesc;
      metaDescription.dataset.en = descs.en || descs.de || finalDesc;
      metaDescription.setAttribute("content", finalDesc);
    }

    document.body.className = data.bodyClass || document.body.className;
    content.innerHTML = data.body;
    content.hidden = true;
    if (gate) gate.style.visibility = "hidden";
    ensureLock(lang);

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      content.hidden = false;
      if (gate) gate.remove();
      document.body.classList.remove("gate-locked");
      const main = document.getElementById("main");
      if (main) {
        main.setAttribute("tabindex", "-1");
        main.focus({ preventScroll: true });
      }
      jumpInstant();
      window.dispatchEvent(new Event("entwurf:revealed"));
      window.addEventListener("hashchange", jumpInstant);
    };

    const script = document.createElement("script");
    script.src = BASE + "assets/js/template.js?v=" + VERSION;
    script.onload = () => window.requestAnimationFrame(finish);
    script.onerror = () => {
      root.classList.remove("js");
      document.querySelectorAll(".reveal").forEach((el) => el.classList.add("is-in"));
      finish();
    };
    document.body.appendChild(script);
  }

  /* ---------- Unlock flows ---------- */
  async function unlockWithKey(key) {
    const payload = await getPayload();
    const data = await decryptPage(key, payload);
    try {
      const raw = await crypto.subtle.exportKey("raw", key);
      sessionStorage.setItem(STORAGE_KEY, bufToB64(raw));
    } catch (e) {}
    reveal(data);
  }

  async function unlockWithPassword(password) {
    const payload = await getPayload();
    const key = await deriveKey(password, b64ToBuf(payload.salt), iterationCount(payload));
    await unlockWithKey(key);
  }

  async function importSavedKey() {
    let saved = null;
    try { saved = sessionStorage.getItem(STORAGE_KEY); } catch (e) {}
    if (!saved) return null;
    try {
      return await crypto.subtle.importKey("raw", b64ToBuf(saved), "AES-GCM", true, ["decrypt"]);
    } catch (e) {
      return null;
    }
  }

  async function trySavedKey() {
    const key = await importSavedKey();
    if (!key) return false;
    try {
      await unlockWithKey(key);
      return true;
    } catch (error) {
      if (error && error.name === "OperationError") {
        try { sessionStorage.removeItem(STORAGE_KEY); } catch (e) {}
        return false;
      }
      showError("load");
      return false;
    }
  }

  if (form) {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (pending || revealed) return;
      hideErrors();
      const password = input ? input.value : "";
      if (!password) {
        showError("empty");
        return;
      }
      if (!window.crypto || !crypto.subtle) {
        showError("load");
        return;
      }
      lastPassword = password;
      setBusy(true);
      try {
        await unlockWithPassword(password);
        lastPassword = "";
      } catch (error) {
        if (error && error.name === "OperationError") showError("auth");
        else showError("load");
      } finally {
        setBusy(false);
      }
    });
  }

  if (input) {
    input.addEventListener("input", () => {
      if (input.getAttribute("aria-invalid") === "true") hideErrors();
    });
  }

  if (retryBtn) {
    retryBtn.addEventListener("click", async () => {
      if (pending || revealed) return;
      hideErrors();
      if (!window.crypto || !crypto.subtle) {
        showError("load");
        return;
      }
      setBusy(true);
      try {
        const key = await importSavedKey();
        if (key) {
          await unlockWithKey(key);
          return;
        }
        if (lastPassword) {
          await unlockWithPassword(lastPassword);
          return;
        }
        showError("load");
      } catch (error) {
        if (error && error.name === "OperationError") showError("auth");
        else showError("load");
      } finally {
        setBusy(false);
      }
    });
  }

  /* ---------- Boot ---------- */
  document.body.classList.add("gate-locked");
  (async () => {
    if (!window.crypto || !crypto.subtle) {
      showError("load");
      return;
    }
    let hasSaved = false;
    try { hasSaved = !!sessionStorage.getItem(STORAGE_KEY); } catch (e) {}
    if (hasSaved) {
      setBusy(true);
      try {
        await trySavedKey();
      } finally {
        setBusy(false);
      }
      if (revealed) return;
    }
    if (!revealed && input && gate) {
      window.setTimeout(() => input.focus({ preventScroll: true }), 120);
    }
  })();
})();
