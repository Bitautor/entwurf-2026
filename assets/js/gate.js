(() => {
  "use strict";

  const root = document.documentElement;
  const page = root.dataset.page || "index";
  const STORAGE_KEY = "entwurf-key-v1";
  const DATA_URL = "data/content.json";

  const gate = document.getElementById("gate");
  const form = document.getElementById("gate-form");
  const input = document.getElementById("gate-password");
  const submit = document.getElementById("gate-submit");
  const errorBox = document.getElementById("gate-error");
  const errorItems = errorBox ? Array.from(errorBox.querySelectorAll("[data-error]")) : [];
  const retryBtn = document.getElementById("gate-retry");
  const content = document.getElementById("site-content");
  const gateLangButtons = document.querySelectorAll("[data-gate-lang]");
  const metaDescription = document.querySelector('meta[name="description"]');

  let payloadPromise = null;
  let pending = false;
  let lastFocusBeforeLock = null;

  /* ---------- Gate language ---------- */
  function readSavedLang() {
    try {
      const saved = localStorage.getItem("k10-lang");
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
      try { localStorage.setItem("k10-lang", root.lang); } catch (e) {}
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
      payloadPromise = fetch(DATA_URL, { cache: "no-store" })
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

  async function decryptPages(key, payload) {
    if (!payload || payload.v !== 1) throw new Error("payload-version");
    if (!payload.iv || !payload.data) throw new Error("payload-format");
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: b64ToBuf(payload.iv) },
      key,
      b64ToBuf(payload.data)
    );
    const parsed = JSON.parse(new TextDecoder().decode(plain));
    const pages = parsed.pages || parsed;
    if (!pages || typeof pages !== "object") throw new Error("payload-empty");
    return pages;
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
        input.focus({ preventScroll: true });
        input.select();
      } else {
        input.removeAttribute("aria-invalid");
      }
    }
    if (retryBtn) retryBtn.hidden = valid !== "load";
  }

  /* ---------- Reveal ---------- */
  function reveal(pages) {
    const data = pages[page] || pages.index;
    if (!data || typeof data.body !== "string") throw new Error("page-missing");
    const lang = currentLang();
    const titles = data.titles || {};
    const descs = data.descs || {};
    if (titles[lang] || titles.de) document.title = titles[lang] || titles.de;
    if (metaDescription && (descs[lang] || descs.de)) {
      metaDescription.setAttribute("content", descs[lang] || descs.de);
    }

    document.body.className = data.bodyClass || document.body.className;
    content.innerHTML = data.body;
    content.hidden = false;

    if (gate) gate.remove();
    document.body.classList.remove("gate-locked");
    root.classList.remove("js");

    const main = document.getElementById("main");
    if (main) {
      main.setAttribute("tabindex", "-1");
      main.focus({ preventScroll: true });
    }

    const jumpToHash = () => {
      const id = location.hash ? location.hash.slice(1) : "";
      if (!id) return;
      let target = null;
      try { target = document.getElementById(id); } catch (e) { return; }
      if (!target) return;
      if (target.tagName === "DETAILS") target.open = true;
      window.requestAnimationFrame(() => {
        target.scrollIntoView({ block: "start" });
      });
    };
    jumpToHash();
    window.addEventListener("hashchange", jumpToHash);

    if (!document.querySelector(".session-lock")) {
      const lock = document.createElement("button");
      lock.type = "button";
      lock.className = "session-lock";
      lock.innerHTML =
        '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
      lock.setAttribute("aria-label", lang === "en" ? "Lock session" : "Sitzung sperren");
      lock.setAttribute("title", lang === "en" ? "Lock session" : "Sitzung sperren");
      lock.addEventListener("click", () => {
        try { sessionStorage.removeItem(STORAGE_KEY); } catch (e) {}
        location.reload();
      });
      document.body.appendChild(lock);
    }

    const script = document.createElement("script");
    script.src = "assets/js/template.js?v=8";
    script.onerror = () => {
      root.classList.remove("js");
      document.querySelectorAll(".reveal").forEach((el) => el.classList.add("is-in"));
      const sw = document.querySelector(".variant-switch");
      if (sw) sw.inert = true;
    };
    document.body.appendChild(script);
  }

  /* ---------- Unlock flows ---------- */
  async function unlockWithKey(key) {
    const payload = await getPayload();
    const pages = await decryptPages(key, payload);
    try {
      const raw = await crypto.subtle.exportKey("raw", key);
      sessionStorage.setItem(STORAGE_KEY, bufToB64(raw));
    } catch (e) {}
    reveal(pages);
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
      if (pending) return;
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
      setBusy(true);
      try {
        await unlockWithPassword(password);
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
      if (pending) return;
      hideErrors();
      if (!window.crypto || !crypto.subtle) {
        showError("load");
        return;
      }
      setBusy(true);
      try {
        const ok = await trySavedKey();
        if (!ok) showError("load");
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
    const ok = await trySavedKey();
    if (!ok && input && gate) {
      window.setTimeout(() => input.focus({ preventScroll: true }), 120);
    }
  })();
})();
