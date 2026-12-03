"use strict";

(async () => {
  const overlay = document.getElementById("welcome");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  if (!overlay || motion.matches || location.hash) return;
  const line = document.getElementById("welcome-line");
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  function finish() {
    overlay.hidden = true;
    window.removeEventListener("keydown", finish);
    window.removeEventListener("pagehide", finish);
    motion.removeEventListener("change", finish);
  }
  async function type(text) {
    for (const letter of text) {
      if (overlay.hidden) return;
      line.textContent += letter;
      if (letter !== " " && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(45);
      await wait(letter === " " ? 135 : 58 + Math.random() * 64);
    }
  }
  overlay.hidden = false;
  window.addEventListener("keydown", finish);
  window.addEventListener("pagehide", finish);
  motion.addEventListener("change", finish);
  try {
    await wait(700);
    await type("Welcome to the second Renaissance.");
    await wait(1400);
    while (!overlay.hidden && line.textContent.length > "Welcome to".length) {
      line.textContent = line.textContent.slice(0, -1);
      await wait(32);
    }
    await wait(240);
    await type(" Prologue.");
    await wait(750);
    overlay.classList.add("leaving");
    await wait(550);
  } finally {
    finish();
  }
})();

(() => {
  const privacy = document.getElementById("privacy");
  function openPrivacy() {
    if (location.hash === "#privacy") privacy.open = true;
  }
  openPrivacy();
  window.addEventListener("hashchange", openPrivacy);

  const form = document.getElementById("waitlist-form");
  const fields = document.getElementById("signup-fields");
  const name = form.elements.namedItem("name");
  const email = form.elements.namedItem("email");
  const button = document.getElementById("signup-submit");
  const status = document.getElementById("signup-status");
  const title = document.getElementById("signup-title");
  const intro = document.getElementById("signup-intro");
  const confirmation = document.getElementById("signup-confirmation");

  if (typeof prologueConfig === "undefined" || !prologueConfig.url || !prologueConfig.publishableKey) {
    status.textContent = "Signups are temporarily unavailable. Please try again later.";
    return;
  }
  if (prologueConfig.localPreview) {
    intro.textContent = "Signups in this preview stay on this computer.";
    privacy.querySelector("p").textContent =
      "This local preview stores signups on this computer. The public waitlist uses a private Supabase database.";
    confirmation.querySelector("p").textContent = "Your name and email were saved to the local waitlist.";
  }

  form.addEventListener("input", (event) => {
    event.target.setCustomValidity("");
    status.textContent = "";
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (fields.disabled) return;

    name.value = name.value.trim();
    email.value = email.value.trim();
    name.setCustomValidity(name.value ? "" : "Enter your name.");
    email.setCustomValidity(
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value) ? "" : "Enter a complete email address.",
    );
    if (!form.reportValidity()) return;

    const payload = { p_name: name.value, p_email: email.value };
    fields.disabled = true;
    button.textContent = "Joining…";
    form.setAttribute("aria-busy", "true");
    status.textContent = "";
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(new URL("/rest/v1/rpc/prologue_join_waitlist", prologueConfig.url), {
        method: "POST",
        headers: { apikey: prologueConfig.publishableKey, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: controller.signal,
      });
      if (!response.ok || (await response.json()) !== true) throw new Error("Signup not confirmed");

      form.reset();
      form.hidden = true;
      intro.hidden = true;
      confirmation.hidden = false;
      title.textContent = "You’re on the list.";
      title.setAttribute("aria-describedby", "signup-confirmation");
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    } catch {
      status.textContent = "We couldn’t confirm your signup. Please try again.";
      button.textContent = "Try again";
    } finally {
      clearTimeout(timeout);
      fields.disabled = false;
      form.removeAttribute("aria-busy");
      if (!form.hidden) button.focus({ preventScroll: true });
    }
  });
  fields.disabled = false;
})();
