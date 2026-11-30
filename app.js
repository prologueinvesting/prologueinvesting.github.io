"use strict";

function startPrologue() {
  const main = document.querySelector("#main"),
    dialog = document.querySelector("#donation-dialog");
  const homeHtml = main.innerHTML,
    cloud = createPrologueBackend(prologueConfig);
  const libraryKey = "prologue.reading-room.v1",
    practiceKey = "prologue.donation-practice.v1";
  function getLocal(key, otherwise) {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? otherwise;
    } catch {
      return otherwise;
    }
  }
  function setLocal(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* Browsing remains available without storage. */
    }
  }
  let local = getLocal(libraryKey, {});
  if (!local || typeof local !== "object" || Array.isArray(local)) local = {};
  if (!Array.isArray(local.saved)) local.saved = [];
  const state = {
    search: "",
    genre: "",
    purpose: "",
    authorSearch: "",
    type: [0, 1, 2].includes(local.typeSize) ? local.typeSize : 1,
  };
  const money = (value) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    }).format(value);
  const count = (value) => new Intl.NumberFormat("en-US").format(value);
  const esc = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
  const icon = (name, extra = "") =>
    `<svg class="icon ${extra}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  const ledger = (rows, classes = "") =>
    `<dl class="ledger ${classes}">${rows.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join("")}</dl>`;
  const path = (b) => "#book/" + b.id,
    date = (v) =>
      new Date(v).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
  const staticBooks = manuscripts.map((b) => ({
    ...b,
    authorId: b.id,
    example: true,
    gifts: b.backers,
    mode: "example",
  }));
  function allBooks() {
    return [
      ...cloud.state.campaigns.map((r) => ({
        id: r.id,
        authorId: r.profile_id || r.id,
        title: r.title,
        author: r.pen_name,
        bio: r.bio,
        genre: r.genre,
        stage: r.stage,
        purpose: r.purpose,
        goal: r.goal,
        pitch: r.pitch,
        ask: r.spending_plan,
        chapter: r.sample_text,
        raised: Number(r.raised_cents) / 100,
        gifts: Number(r.gifts),
        mode: r.checkout_mode,
        feeBps: r.fee_bps,
        example: false,
      })),
      ...staticBooks,
    ];
  }
  const find = (id) => allBooks().find((b) => b.id === id);
  const saved = () => (cloud.state.user ? cloud.state.saved : local.saved);
  const current = () => {
    const parts = (location.hash.slice(1) || "discover").split("/");
    return parts[0] === "main" ? ["discover"] : parts;
  };
  let currentGift = null,
    timer,
    lastRoute = "",
    updateToken = 0,
    cloudCatalogReady = false;
  const savesPending = new Set(),
    updateCache = new Map();
  function announce(text) {
    const n = document.querySelector("#notice");
    n.textContent = text;
    n.classList.add("is-visible");
    clearTimeout(timer);
    timer = setTimeout(() => n.classList.remove("is-visible"), 3300);
  }
  const ed = prologueEditorial({ esc, icon, ledger, money });
  const work = prologueWorkspaces({
    cloud,
    esc,
    icon,
    money,
    ledger,
    announce,
    render,
    legacyDraft: () => ({ ...exampleDraft, ...(local.draft || {}) }),
  });
  function legacyExample() {
    return getLocal(practiceKey + "." + (cloud.state.user?.id || "guest"), []);
  }
  function plate(b, cls = "") {
    return b.art
      ? `<img class="${cls}" src="./assets/art/${b.art}.webp" width="750" height="500" alt="${esc(b.alt)}">`
      : `<div class="type-plate ${cls}" aria-label="Manuscript cover"><span>${esc(b.genre)}</span><strong>${esc(b.title)}</strong><i>${esc(b.author)}</i></div>`;
  }
  function bookmark(b, compact = false) {
    const on = saved().includes(b.id);
    return `<button type="button" class="${compact ? "card-save icon-button" : "button quiet"} save-button" data-action="save" data-id="${esc(b.id)}" aria-label="${on ? "Remove" : "Save"} ${esc(b.title)} ${on ? "from" : "to"} my shelf" aria-pressed="${on}">${icon("bookmark")}${compact ? "" : on ? "Saved to shelf" : "Save to shelf"}</button>`;
  }
  function progress(b) {
    const percent = Math.round((b.raised / b.goal) * 100) || 0;
    return `<div class="funding-line"><span><strong>${money(b.raised)}</strong> of ${money(b.goal)}</span><span>${percent}%</span></div><progress class="funding-bar" max="${b.goal}" value="${Math.min(b.raised, b.goal)}" aria-label="${percent}% of the campaign goal"></progress>`;
  }
  function card(b) {
    return `<article class="book-card"><div class="card-art"><a aria-label="Open ${esc(b.title)}" href="${path(b)}">${plate(b)}</a>${bookmark(b, true)}</div><div class="card-body"><p class="genre">${esc(b.genre)}${b.example ? " · Example" : ""}</p><h3><a href="${path(b)}">${esc(b.title)}</a></h3><p class="byline">by <a href="#author/${b.authorId}">${esc(b.author)}</a></p><p class="card-pitch">${esc(b.pitch)}</p></div><div class="card-funding">${progress(b)}</div></article>`;
  }
  function crumb(rows) {
    return `<nav class="crumb" aria-label="Breadcrumb">${rows.map(([label, href]) => (href ? `<a href="${href}">${esc(label)}</a>` : `<span aria-current="page">${esc(label)}</span>`)).join('<span class="slash" aria-hidden="true">/</span>')}</nav>`;
  }
  function heading(label, h, desc) {
    return `<header class="page-heading"><p class="overline ruled-label">${esc(label)}</p><h1>${esc(h)}</h1><p>${esc(desc)}</p></header>`;
  }
  function drop(id, label, items, selected) {
    return `<label class="filter-field"><span>${label}</span><span class="plain-select"><select id="${id}"><option value="">All ${label.toLowerCase()}</option>${items.map((v) => `<option ${v === selected ? "selected" : ""}>${esc(v)}</option>`).join("")}</select>${icon("down", "chevron")}</span></label>`;
  }
  function fillCatalog() {
    const box = document.querySelector("#catalog-grid");
    if (!box) return;
    const query = state.search.trim().toLowerCase();
    const list = allBooks().filter(
      (b) =>
        (!state.genre || b.genre === state.genre) &&
        (!state.purpose || b.purpose === state.purpose) &&
        [b.title, b.author, b.pitch].some((v) => v.toLowerCase().includes(query)),
    );
    box.innerHTML =
      list.map(card).join("") ||
      '<div class="no-results"><h2>No matching manuscripts</h2><p>Try another title, writer or expense.</p><button class="text-link" data-action="clear-filters">Clear filters</button></div>';
    document.querySelector("#catalog-count").textContent =
      `${list.length} ${list.length === 1 ? "manuscript" : "manuscripts"}`;
  }
  function catalogPage() {
    const books = allBooks();
    return `<div class="wrap inner-page">${heading("The collection", "The manuscript catalog", "Read a chapter, meet the writer, and see what a donation would help cover.")}<div class="catalog-filters"><label class="filter-field"><span>Search</span><input id="catalog-search" type="search" value="${esc(state.search)}" placeholder="Title or author"></label>${drop("genre-filter", "Genres", [...new Set(books.map((b) => b.genre))], state.genre)}${drop("purpose-filter", "Expenses", [...new Set(books.map((b) => b.purpose))], state.purpose)}</div><div class="results-heading"><span id="catalog-count" role="status"></span><span>Example campaigns accept practice donations only.</span></div>${cloud.state.catalogError ? '<p class="inline-note">Community campaigns are temporarily unavailable. The example collection is open. <button class="text-link" data-action="refresh-catalog">Retry</button></p>' : ""}<div class="catalog-grid" id="catalog-grid"></div></div>`;
  }
  function intro(b) {
    return b.example ? "Fictional campaign" : "Author campaign";
  }
  function sourceFor(b) {
    return b.example
      ? readingSamples[b.id]
      : {
          title: b.title,
          author: b.author,
          parts: [{ heading: "Chapter excerpt", paragraphs: b.chapter.split(/\n\s*\n/).filter(Boolean) }],
        };
  }
  function reader(b, pos) {
    const src = sourceFor(b),
      idx = Math.min(src.parts.length, Math.max(1, Math.trunc(Number(pos)) || 1)),
      part = src.parts[idx - 1];
    return `<div class="wrap inner-page reader-page">${crumb([[b.title, path(b) + "/chapters"], ["Chapter reader"]])}<div class="reader-tools"><label class="select-control"><span class="sr-only">Choose excerpt</span><select id="chapter-choice" data-id="${b.id}">${src.parts.map((p, i) => `<option value="${i + 1}" ${idx === i + 1 ? "selected" : ""}>Excerpt ${i + 1} of ${src.parts.length}</option>`).join("")}</select>${icon("down", "chevron")}</label><div class="type-controls" role="group" aria-label="Text size"><button data-action="type" data-step="-1" aria-label="Decrease text size" ${state.type === 0 ? "disabled" : ""}>A−</button><button data-action="type" data-step="1" aria-label="Increase text size" ${state.type === 2 ? "disabled" : ""}>A+</button></div></div><article class="reading-copy" data-size="${state.type}"><header><p class="overline">From ${esc(src.title)}</p><h1>${esc(part.heading)}</h1><p class="author-line">by ${esc(src.author)}</p></header><div class="reading-text">${part.paragraphs.map((p) => `<p>${esc(p)}</p>`).join("")}</div>${b.example ? `<p class="source-credit">This public-domain passage illustrates the reader in a fictional campaign. <a class="text-link" href="${src.url}" target="_blank" rel="noreferrer">Standard Ebooks edition</a></p>` : ""}<nav class="reader-bottom"><a class="text-link" href="${path(b)}">Back to manuscript</a><a class="button secondary" href="${idx < src.parts.length ? "#read/" + b.id + "/" + (idx + 1) : path(b) + "/funding"}">${idx < src.parts.length ? "Next excerpt" : "See the funding plan"}</a></nav></article></div>`;
  }
  function updatesContent(b) {
    const rows = b.example ? b.updates : updateCache.get(b.id);
    if (!rows) return '<p role="status">Loading writer updates…</p>';
    if (typeof rows === "string")
      return `<p>${esc(rows)} <button class="text-link" data-action="reload-updates">Retry</button></p>`;
    return rows.length
      ? `<div class="update-list">${rows.map((r) => `<article><p class="overline">${esc(r.date || date(r.created_at))}</p><h3>${esc(r.title)}</h3><p class="white-space">${esc(r.body)}</p></article>`).join("")}</div>`
      : "<p>The writer has not posted an update yet.</p>";
  }
  async function loadUpdates(b) {
    const tick = ++updateToken;
    try {
      updateCache.set(b.id, await cloud.updates(b.id));
    } catch (e) {
      updateCache.set(b.id, cloud.errorText(e));
    }
    if (tick === updateToken && current()[1] === b.id && current()[2] === "updates") render(false);
  }
  function fundingText(b) {
    return `<h2>Where the money goes</h2><p class="white-space">${esc(b.ask)}</p>${
      b.budget
        ? ledger(
            [...b.budget.map(([k, v]) => [k, money(v)]), ["Campaign goal", money(b.goal)]],
            "total-last",
          )
        : ledger([
            ["Main expense", b.purpose],
            ["Gross fundraising goal", money(b.goal)],
          ])
    }<p>${b.example ? "The amounts in this example are planning figures. " : ""}The goal is a gross amount. Prologue’s 5% fee and payment processing reduce the writer’s proceeds. Gifts can still reach the author if the goal is missed.</p><a class="text-link" href="./legal.html#fees">Fees, payouts and refunds</a>`;
  }
  function book(b, t = "overview") {
    const src = sourceFor(b),
      tabs = [
        ["overview", "Overview"],
        ["chapters", "Chapters"],
        ["funding", "Funding plan"],
        ["updates", "Writer updates"],
      ];
    if (!tabs.some(([id]) => id === t)) t = "overview";
    let panel;
    if (t === "chapters")
      panel = `<h2>Read the opening pages</h2><p>${b.example ? `This example uses excerpts from ${esc(src.title)} by ${esc(src.author)}.` : `The author selected this excerpt for public reading.`}</p><div class="chapter-list">${src.parts.map((part, i) => `<a href="#read/${b.id}/${i + 1}">${icon("book")}<span>${esc(part.heading)}</span><span class="chapter-meta">Excerpt ${i + 1}</span></a>`).join("")}</div>`;
    else if (t === "funding") panel = fundingText(b);
    else if (t === "updates") panel = `<h2>From the writer</h2>${updatesContent(b)}`;
    else
      panel = `<h2>About the manuscript</h2><p class="white-space">${esc(b.synopsis || b.pitch)}</p>${ledger([["Draft stage", b.stage], ...(b.words ? [["Length", count(b.words) + " words"]] : []), ["Main expense", b.purpose]])}<h3>About the writer</h3><p>${esc(b.bio || `${b.author} is working on ${b.title}.`)}</p><a class="text-link" href="#author/${b.authorId}">Writer profile</a>`;
    return `<div class="wrap inner-page book-page">${crumb([["Manuscripts", "#manuscripts"], [b.title]])}<section class="book-intro">${plate(b, "book-plate")}<div><p class="overline">${esc(b.genre)} · ${intro(b)}</p><h1>${esc(b.title)}</h1><p class="author-line">by <a href="#author/${b.authorId}">${esc(b.author)}</a></p><p class="book-deck">${esc(b.pitch)}</p><div class="actions"><a class="button primary" href="#read/${b.id}/1">${icon("book")}Read a chapter</a>${bookmark(b)}</div></div></section><div class="detail-columns"><div><nav class="detail-nav" aria-label="Campaign sections">${tabs.map(([id, n]) => `<a href="${path(b) + (id === "overview" ? "" : "/" + id)}" ${t === id ? 'aria-current="page"' : ""}>${n}</a>`).join("")}</nav><div class="prose detail-panel">${panel}</div></div><aside class="funding-box"><p class="overline">${b.example ? "Illustrative campaign" : "Reader donations"}</p><h2>${money(b.goal)} goal</h2>${progress(b)}<p class="backer-count">${count(b.gifts)} ${b.example ? "sample " : ""}donations · ${esc(b.purpose)}</p>${b.mode === "off" ? '<p class="inline-note">Donations have not opened for this campaign.</p>' : `<button class="button primary full" data-action="donate" data-id="${b.id}">${b.example ? "Try a donation" : b.mode === "test" ? "Open test donation" : "Donate to the writer"}</button>`}<p class="fine">${b.example ? "Fictional writer. No payment is taken." : b.mode === "test" ? "Test mode. No real money moves." : "A one-time personal gift to the writer."} <a class="text-link" href="./legal.html#giving">Giving disclosures</a></p></aside></div></div>`;
  }
  function authors() {
    return `<div class="wrap inner-page">${heading("The directory", "Meet the writers", "Find a writer by name, read their opening pages, and see what they need for the next draft.")}<label class="field author-search"><span>Find an author</span><input id="author-search" type="search" value="${esc(state.authorSearch)}" placeholder="Name or manuscript"></label><div id="author-results" class="directory"></div></div>`;
  }
  function fillAuthors() {
    const container = document.querySelector("#author-results");
    if (!container) return;
    const matches = allBooks()
      .filter((b) => (b.author + " " + b.title).toLowerCase().includes(state.authorSearch.toLowerCase()))
      .sort((a, b) => a.author.localeCompare(b.author));
    const seen = new Set();
    const hits = matches.filter((book) => {
      if (seen.has(book.authorId)) return false;
      seen.add(book.authorId);
      return true;
    });
    container.innerHTML =
      hits
        .map(
          (b) =>
            `<article>${plate(b)}<div><p class="genre">${esc(b.genre)}${b.example ? " · Example" : ""}</p><h2><a href="#author/${b.authorId}">${esc(b.author)}</a></h2><p>${esc(b.bio || b.pitch)}</p><a class="text-link" href="#author/${b.authorId}">View profile</a></div></article>`,
        )
        .join("") || "<p>No writers match that search.</p>";
  }
  function author(b) {
    const otherBooks = allBooks().filter((other) => other.authorId === b.authorId && other.id !== b.id);
    const otherWork = otherBooks.length
      ? `<section class="desk-section"><h2>More from ${esc(b.author)}</h2><div class="catalog-grid">${otherBooks.map(card).join("")}</div></section>`
      : "";
    return `<div class="wrap inner-page">${crumb([["Author directory", "#authors"], [b.author]])}<section class="book-intro">${plate(b, "book-plate")}<div><p class="overline">${intro(b)}</p><h1>${esc(b.author)}</h1><p class="book-deck">${esc(b.bio || `Author of ${b.title}.`)}</p><a class="button primary" href="${path(b)}">Read the campaign</a></div></section><div class="info-columns"><article class="prose"><p class="genre">${esc(b.genre)}</p><h2>${esc(b.title)}</h2><p>${esc(b.synopsis || b.pitch)}</p><h3>What reader support would cover</h3><p>${esc(b.ask)}</p></article><aside class="paper-panel"><p class="overline">At the desk</p>${ledger(
      [
        ["Manuscript stage", b.stage],
        ["Funding goal", money(b.goal)],
        ["Main expense", b.purpose],
      ],
    )}<a class="text-link" href="#read/${b.id}/1">Read a chapter</a></aside></div>${otherWork}</div>`;
  }
  function shelf() {
    const rows = saved(),
      practice = legacyExample();
    return `<div class="wrap inner-page">${heading("Reading room", "My shelf", cloud.state.user ? "Your bookmarks are saved to your Prologue account." : "Bookmarks stay in this browser. Sign in to keep a shelf across devices.")}${!cloud.state.user ? '<a class="text-link" href="#account/sign-in/shelf">Sign in to your shelf</a>' : ""}${cloud.state.error ? `<p class="service-note">${esc(cloud.state.error)}</p>` : ""}<section class="desk-section"><h2>Saved manuscripts</h2>${
      rows.length
        ? `<div class="saved-list">${rows
            .map((id) => {
              const b = find(id);
              return b
                ? `<article>${plate(b)}<div><p class="genre">${esc(b.genre)}</p><h3><a href="${path(b)}">${esc(b.title)}</a></h3><p>by ${esc(b.author)}</p></div>${bookmark(b, true)}</article>`
                : `<article><p>Campaign currently unavailable.</p><button class="text-link" data-action="save" data-id="${esc(id)}">Remove bookmark</button></article>`;
            })
            .join("")}</div>`
        : `<p class="muted">Use the bookmark on any manuscript to save it here.</p><a class="text-link" href="#manuscripts">Browse manuscripts</a>`
    }</section><section class="desk-section"><h2>Donation history</h2><p>Signed-in gifts and their payment status appear in your account.</p><a class="text-link" href="#account">Open my account</a></section>${
      Array.isArray(practice) && practice.length
        ? `<section class="desk-section"><h2>Practice receipts</h2><p>Sample gifts on this device. No money was collected.</p>${ledger(
            practice
              .filter((p) => staticBooks.some((b) => b.id === p.id) && Number.isSafeInteger(p.cents))
              .slice(-12)
              .reverse()
              .map((p) => [find(p.id).title, money(p.cents / 100)]),
          )}</section>`
        : ""
    }</div>`;
  }
  function render(navigate = false) {
    const parts = current();
    let [p, id, tab] = parts;
    const b = p === "author" ? allBooks().find((book) => book.authorId === id) || find(id) : find(id);
    const before = lastRoute.split("/"),
      route = parts.join("/");
    if (navigate && dialog.open) dialog.close();
    let title = "";
    if (p === "discover") {
      main.innerHTML = homeHtml;
      document.querySelector("#home-books").innerHTML = allBooks().slice(0, 3).map(card).join("");
      document.querySelector("#home-notes").innerHTML = ed.homeNotes();
      title = "Books in the making";
    } else if (p === "manuscripts") {
      main.innerHTML = catalogPage();
      fillCatalog();
      title = "Manuscripts";
    } else if (["book", "read", "author"].includes(p) && b) {
      main.innerHTML = p === "book" ? book(b, tab) : p === "read" ? reader(b, tab) : author(b);
      title = p === "author" ? b.author : b.title;
    } else if (
      ["book", "read", "author"].includes(p) &&
      !b &&
      uuid.test(id) &&
      !cloudCatalogReady &&
      cloud.state.available
    ) {
      main.innerHTML = `<div class="wrap inner-page">${heading("Reading room", "Opening campaign", "Loading the published manuscript.")}</div>`;
      title = "Opening campaign";
    } else if (p === "authors" || p === "industry") {
      main.innerHTML = authors();
      fillAuthors();
      title = "Authors";
    } else if (p === "how") {
      main.innerHTML = ed.how();
      title = "How giving works";
    } else if (p === "journal") {
      main.innerHTML = ed.journal(id);
      title = ed.notes.find((n) => n.id === id)?.title || "Field notes";
    } else if (p === "writers" && !id) {
      main.innerHTML = ed.writers();
      title = "For writers";
    } else if (p === "apply" || p === "writers") {
      main.innerHTML =
        p === "writers"
          ? work.application("example", id === "preview" ? "preview" : "")
          : work.application(id || "new", tab);
      title = "Writer’s desk";
    } else if (p === "account") {
      main.innerHTML = work.account(parts);
      title = "Member account";
    } else if (p === "shelf") {
      main.innerHTML = shelf();
      title = "My shelf";
    } else if (p === "support") {
      main.innerHTML = work.support();
      title = "Help & contact";
    } else if (p === "review") {
      main.innerHTML = work.reviewer(id);
      title = "Editorial review";
    } else if (p === "receipt") {
      main.innerHTML = work.receiptPage(id);
      title = "Donation receipt";
    } else {
      main.innerHTML = `<div class="wrap inner-page">${heading("Reading room", "Page unavailable", "This page may have moved, or the author may have paused their campaign.")}<a class="button primary" href="#manuscripts">Browse manuscripts</a></div>`;
      title = "Page unavailable";
    }
    document.title = title + " | Prologue";
    const activeNav =
      {
        book: "manuscripts",
        read: "manuscripts",
        author: "authors",
        apply: "writers",
        industry: "authors",
        support: "account",
        review: "account",
      }[p] || p;
    for (const a of document.querySelectorAll("[data-nav]")) {
      if (a.dataset.nav === activeNav) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    }
    document.querySelector("#account-link").textContent = cloud.state.user ? "Account" : "Sign in";
    if (navigate) {
      closeMenu();
      if (p === "book" && before[0] === p && before[1] === id)
        main.querySelector(".detail-nav [aria-current]")?.focus({ preventScroll: true });
      else {
        window.scrollTo(0, 0);
        main.focus({ preventScroll: true });
      }
    }
    lastRoute = route;
  }
  function navigate(initial = false) {
    const parts = current();
    void work.enter(parts);
    render(!initial);
    const b = find(parts[1]);
    if (parts[0] === "book" && parts[2] === "updates" && b && !b.example) void loadUpdates(b);
  }
  function closeMenu() {
    const t = document.querySelector(".menu-button");
    document.querySelector("#primary-nav").classList.remove("is-open");
    t.setAttribute("aria-expanded", "false");
    t.setAttribute("aria-label", "Open navigation");
    t.innerHTML = icon("menu");
  }
  async function toggleSave(id, button) {
    if (savesPending.has(id)) return;
    const exists = saved().includes(id);
    savesPending.add(id);
    button.disabled = true;
    try {
      if (cloud.state.user) await cloud.bookmark(id, !exists);
      else {
        local.saved = exists ? local.saved.filter((v) => v !== id) : [...local.saved, id];
        setLocal(libraryKey, local);
      }
      render(false);
      const replacement = Array.from(main.querySelectorAll('[data-action="save"]')).find(
        (x) => x.dataset.id === id,
      );
      replacement?.focus({ preventScroll: true });
      announce(exists ? "Removed from your shelf." : "Saved to your shelf.");
    } catch (e) {
      announce(cloud.errorText(e));
    } finally {
      button.disabled = false;
      savesPending.delete(id);
    }
  }
  function openDonation(b) {
    if (!b || b.mode === "off") return;
    currentGift = { b, attempt: null, attemptAmount: null };
    const example = b.example,
      test = b.mode === "test";
    dialog.innerHTML = `<form id="donation-form"><div class="dialog-top"><p class="overline">${example ? "Practice donation" : test ? "Stripe test checkout" : "One-time donation"}</p><button type="button" class="icon-button" data-action="close-dialog" aria-label="Close donation form">${icon("close")}</button></div><h2 id="donation-heading">Give to ${esc(b.author)}</h2><p class="muted">${esc(b.title)} · ${esc(b.purpose)}</p><label class="field"><span>Your gift in US dollars</span><span class="currency-field"><span>$</span><input id="donation-amount" name="amount" type="number" required min="1" max="10000" step=".01" value="25" inputmode="decimal"></span></label><div class="preset-list" role="group" aria-label="Donation amount">${[10, 25, 50, 100].map((n) => `<button type="button" data-action="amount" data-amount="${n}" aria-pressed="${n === 25}">${money(n)}</button>`).join("")}</div><div id="donation-split"></div><p class="fine">Stripe processing fees also come out of the author’s share. The campaign goal does not hold up a payout.</p><p class="fine"><a class="text-link" href="./legal.html#fees" target="_blank" rel="noopener">Fees and refunds</a> · <a class="text-link" href="./legal.html#giving" target="_blank" rel="noopener">Giving terms</a></p><label class="check-field"><input name="consent" type="checkbox" required><span>I am 18 or older and understand this is a personal gift to the writer. It carries no financial or publishing rights.</span></label><button class="button primary full" type="submit">${example ? "Make a practice receipt" : test ? "Continue to test checkout" : "Continue to Stripe"}</button><p data-form-message class="form-message" role="status">${example ? "Fictional campaign. No payment details are collected." : test ? "Test payments only. Use a Stripe test card." : "You can review the total in Stripe before paying."}</p></form>`;
    dialog.showModal();
    updateSplit();
    dialog.querySelector("button").focus();
  }
  function amountInCents() {
    const raw = dialog.querySelector("#donation-amount")?.value || "";
    if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) return null;
    const [d, c = ""] = raw.split(".");
    const n = Number(d) * 100 + Number(c.padEnd(2, "0"));
    return n >= 100 && n <= 1000000 ? n : null;
  }
  function updateSplit() {
    const n = amountInCents();
    const field = dialog.querySelector("#donation-amount");
    field.setCustomValidity(
      field.value && n === null ? "Enter $1 to $10,000 using up to two decimal places." : "",
    );
    const fee = n ? Math.round((n * (currentGift.b.feeBps ?? 500)) / 10000) : 0;
    dialog.querySelector("#donation-split").innerHTML = n
      ? ledger([
          ["Your total", money(n / 100)],
          ["Prologue fee (5%)", money(fee / 100)],
          ["Author before processing", money((n - fee) / 100)],
        ])
      : "";
    dialog
      .querySelectorAll("[data-amount]")
      .forEach((b) => b.setAttribute("aria-pressed", Number(b.dataset.amount) * 100 === n));
  }
  async function submitDonation(form) {
    const cents = amountInCents();
    if (!currentGift || !form.reportValidity() || !cents || form.dataset.busy) return;
    const attempt = currentGift,
      b = attempt.b;
    if (!b.example && attempt.attemptAmount !== cents) {
      attempt.attempt = crypto.randomUUID();
      attempt.attemptAmount = cents;
    }
    form.dataset.busy = "true";
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    try {
      if (b.example) {
        const history = legacyExample();
        setLocal(
          practiceKey + "." + (cloud.state.user?.id || "guest"),
          [...(Array.isArray(history) ? history : []), { id: b.id, cents }].slice(-100),
        );
        dialog.innerHTML = `<div class="pledge-success"><p class="overline">Practice receipt</p><h2 id="donation-heading">${money(cents / 100)} for ${esc(b.author)}</h2><p>This was a fictional gift. The receipt is on your shelf and no money was collected.</p><div class="actions"><a class="button primary" href="#shelf">View my shelf</a><button class="button secondary" data-action="close-dialog">Close</button></div></div>`;
        dialog.querySelector("a").focus();
        return;
      }
      form.querySelector("[data-form-message]").textContent = "Opening hosted checkout…";
      const result = await cloud.payment({
        action: "checkout",
        campaign: b.id,
        attempt: attempt.attempt,
        amount_cents: cents,
        consent_version: prologueConfig.policyVersion,
        fee_cents: Math.round((cents * b.feeBps) / 10000),
        mode: b.mode,
      });
      if (dialog.open && currentGift === attempt) location.assign(result.url);
    } catch (e) {
      form.querySelector("[data-form-message]").textContent = cloud.errorText(e);
    } finally {
      delete form.dataset.busy;
      button.disabled = false;
    }
  }
  document.addEventListener("click", (ev) => {
    const workButton = ev.target.closest("[data-work]");
    if (workButton) {
      void work.click(workButton);
      return;
    }
    const a = ev.target.closest("[data-action]");
    if (!a) {
      if (ev.target.closest(".skip-link")) {
        ev.preventDefault();
        main.focus();
      }
      if (ev.target.closest("a[href]")?.getAttribute("href") === location.hash) closeMenu();
      return;
    }
    const k = a.dataset.action;
    if (k === "menu") {
      const open = document.querySelector("#primary-nav").classList.toggle("is-open");
      a.setAttribute("aria-expanded", open);
      a.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
      a.innerHTML = icon(open ? "close" : "menu");
    }
    if (k === "save") void toggleSave(a.dataset.id, a);
    if (k === "clear-filters") {
      Object.assign(state, { search: "", genre: "", purpose: "" });
      render(false);
    }
    if (k === "refresh-catalog") void cloud.catalog().then(() => render(false));
    if (k === "reload-updates") void loadUpdates(find(current()[1]));
    if (k === "donate") openDonation(find(a.dataset.id));
    if (k === "close-dialog") dialog.close();
    if (k === "amount") {
      dialog.querySelector("#donation-amount").value = a.dataset.amount;
      updateSplit();
    }
    if (k === "type") {
      state.type = Math.min(2, Math.max(0, state.type + Number(a.dataset.step)));
      local.typeSize = state.type;
      setLocal(libraryKey, local);
      render(false);
      main.querySelector(`[data-step="${a.dataset.step}"]:not(:disabled)`)?.focus({ preventScroll: true });
    }
  });
  document.addEventListener("input", (ev) => {
    const el = ev.target;
    if (el.id === "catalog-search") {
      state.search = el.value;
      fillCatalog();
    }
    if (el.id === "author-search") {
      state.authorSearch = el.value;
      fillAuthors();
    }
    if (el.id === "donation-amount") updateSplit();
    work.updateInput(el);
  });
  document.addEventListener("change", (ev) => {
    const el = ev.target;
    if (el.id === "genre-filter" || el.id === "purpose-filter") {
      state[el.id === "genre-filter" ? "genre" : "purpose"] = el.value;
      fillCatalog();
    }
    if (el.id === "chapter-choice") location.hash = "#read/" + el.dataset.id + "/" + el.value;
    work.updateInput(el);
  });
  document.addEventListener("submit", (ev) => {
    const f = ev.target;
    if (f.id === "donation-form") {
      ev.preventDefault();
      void submitDonation(f);
    } else if (f.dataset.workForm) {
      ev.preventDefault();
      void work.submit(f, ev.submitter);
    }
  });
  dialog.addEventListener("close", () => {
    currentGift = null;
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && document.querySelector("#primary-nav").classList.contains("is-open")) {
      closeMenu();
      document.querySelector(".menu-button").focus();
    }
  });
  window.addEventListener("hashchange", () => navigate());
  navigate(true);
  void cloud.start((reason) => {
    const p = current()[0];
    if (reason === "catalog") {
      cloudCatalogReady = true;
      if (
        !dialog.open &&
        ["book", "read", "author", "shelf", "discover", "manuscripts", "authors"].includes(p)
      )
        render(false);
      const [, id, tab] = current(),
        b = find(id);
      if (p === "book" && tab === "updates" && b && !b.example && !updateCache.has(id)) void loadUpdates(b);
      return;
    }
    if (reason === "identity") {
      work.clearSession();
      if (dialog.open) dialog.close();
    }
    document.querySelector("#account-link").textContent = cloud.state.user ? "Account" : "Sign in";
    if (
      ["account", "apply", "review", "support", "shelf", "receipt"].includes(p) ||
      reason === "identity"
    ) {
      void work.enter(current());
      render(false);
    }
  });
}

startPrologue();
