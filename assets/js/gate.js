(() => {
  "use strict";

  const page = document.documentElement.dataset.page || "index";
  const STORAGE_KEY = "entwurf-key-v1";
  const DATA_URL = "data/content.json";

  const gate = document.getElementById("gate");
  const form = document.getElementById("gate-form");
  const input = document.getElementById("gate-password");
  const error = document.getElementById("gate-error");
  const content = document.getElementById("site-content");

  let payloadPromise = null;

  const b64ToBuf = (value) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
  const bufToB64 = (buffer) => btoa(String.fromCharCode(...new Uint8Array(buffer)));

  function getPayload() {
    if (!payloadPromise) {
      payloadPromise = fetch(DATA_URL, { cache: "no-store" }).then((response) => {
        if (!response.ok) throw new Error("content-unavailable");
        return response.json();
      });
    }
    return payloadPromise;
  }

  async function deriveKey(password, salt) {
    const material = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(password),
      "PBKDF2",
      false,
      ["deriveKey"]
    );
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt, iterations: 250000, hash: "SHA-256" },
      material,
      { name: "AES-GCM", length: 256 },
      true,
      ["decrypt"]
    );
  }

  async function decrypt(key, payload) {
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: b64ToBuf(payload.iv) },
      key,
      b64ToBuf(payload.data)
    );
    const parsed = JSON.parse(new TextDecoder().decode(plain));
    return parsed.pages || parsed;
  }

  function reveal(pages) {
    const data = pages[page] || pages.index;
    if (!data) throw new Error("page-missing");

    content.innerHTML = data.body;
    content.hidden = false;
    gate.remove();
    document.body.classList.remove("gate-locked");

    const script = document.createElement("script");
    script.src = "assets/js/template.js?v=4";
    document.body.appendChild(script);
  }

  async function unlockWithKey(key) {
    const payload = await getPayload();
    const pages = await decrypt(key, payload);
    const raw = await crypto.subtle.exportKey("raw", key);
    try { sessionStorage.setItem(STORAGE_KEY, bufToB64(raw)); } catch (e) {}
    reveal(pages);
  }

  async function unlockWithPassword(password) {
    const payload = await getPayload();
    const key = await deriveKey(password, b64ToBuf(payload.salt));
    await unlockWithKey(key);
  }

  async function trySavedKey() {
    let saved = null;
    try { saved = sessionStorage.getItem(STORAGE_KEY); } catch (e) {}
    if (!saved) return false;
    try {
      const key = await crypto.subtle.importKey(
        "raw",
        b64ToBuf(saved),
        "AES-GCM",
        true,
        ["decrypt"]
      );
      await unlockWithKey(key);
      return true;
    } catch (e) {
      try { sessionStorage.removeItem(STORAGE_KEY); } catch (err) {}
      return false;
    }
  }

  function showError() {
    error.hidden = false;
    gate.classList.add("is-shaking");
    window.setTimeout(() => gate.classList.remove("is-shaking"), 450);
    input.select();
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    error.hidden = true;
    const password = input.value;
    if (!password) {
      input.focus();
      return;
    }
    form.classList.add("is-busy");
    try {
      await unlockWithPassword(password);
    } catch (e) {
      window.__gateError = { name: e.name, message: e.message, stack: String(e.stack).slice(0,600) };
      console.error("Entwurf: Entsperren fehlgeschlagen", e);
      showError();
    } finally {
      form.classList.remove("is-busy");
    }
  });

  document.body.classList.add("gate-locked");
  trySavedKey().then((ok) => {
    if (!ok) window.setTimeout(() => input.focus(), 120);
  });
})();
