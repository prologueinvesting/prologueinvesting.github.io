"use strict";

function startPrologue() {
  const main = document.querySelector("#main"),
    dialog = document.querySelector("#donation-dialog");
  const homeHtml = main.innerHTML,
    cloud = createPrologueBackend(prologueConfig);
  const libraryKey = "prologue.reading-room.v1";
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
    featureId: "",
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
  function allBooks() {
    return [
      ...cloud.state.campaigns.map((row) => ({
        id: row.id,
        authorId: row.profile_id || row.id,
        title: row.title,
        author: row.pen_name,
        bio: row.bio,
        genre: row.genre,
        stage: row.stage,
        purpose: row.purpose,
        goal: row.goal,
        pitch: row.pitch,
        ask: row.spending_plan,
        chapter: row.sample_text,
        raised: Number(row.raised_cents) / 100,
        gifts: Number(row.gifts),
        mode: row.checkout_mode,
        feeBps: row.fee_bps,
      })),
      ...libraryBooks,
    ];
  }
  const find = (id) => allBooks().find((b) => b.id === id || b.shelfKey === id);
  const shelfId = (b) => b.shelfKey || b.id;
  const saved = () => (cloud.state.user ? cloud.state.saved : local.saved);
  const current = () => {
    const parts = (location.hash.slice(1) || "discover").split("/");
    return parts[0] === "main" ? ["discover"] : parts;
  };
  let currentGift = null,
    timer,
    lastRoute = "",
    updateToken = 0;
  const savesPending = new Set(),
    updateCache = new Map();
  function announce(message) {
    const notice = document.querySelector("#notice");
    notice.textContent = message;
    notice.classList.add("is-visible");
    clearTimeout(timer);
    timer = setTimeout(() => notice.classList.remove("is-visible"), 3300);
  }
  const ed = prologueEditorial({ icon, ledger });
  const work = prologueWorkspaces({ cloud, esc, icon, money, ledger, announce, render });

  function jacket(b) {
    const style = b.jacket || "manuscript";
    return `<div class="jacket jacket-${style}" aria-hidden="true">
      ${b.art ? `<img src="./assets/art/${b.art}" width="640" height="440" alt="" loading="lazy">` : ""}
      <span class="jacket-type"><span class="jacket-author">${esc(b.author)}</span><span class="jacket-title">${esc(b.title)}</span></span>
    </div>`;
  }
  function plate(b, cls = "") {
    const description = cls === "detail-art" && b.alt ? ` role="img" aria-label="${esc(b.alt)}"` : "";
    return `<div class="book-mat mat-${b.jacket || "manuscript"} ${cls}"${description}>${jacket(b)}</div>`;
  }
  function bookmark(b, compact = false) {
    const key = shelfId(b),
      on = saved().includes(key);
    return `<button type="button" class="${compact ? "card-save icon-button" : "button secondary"} save-button" data-action="save" data-id="${esc(key)}" aria-label="${on ? "Remove" : "Save"} ${esc(b.title)} ${on ? "from" : "to"} my shelf" aria-pressed="${on}">${icon("bookmark")}${compact ? "" : on ? "Saved to shelf" : "Save to shelf"}</button>`;
  }
  function progress(b) {
    const percent = Math.round((b.raised / b.goal) * 100) || 0;
    return `<div class="funding-line"><span><strong>${money(b.raised)}</strong> of ${money(b.goal)}</span><span>${percent}%</span></div><progress class="funding-bar" max="${b.goal}" value="${Math.min(b.raised, b.goal)}" aria-label="${percent}% of the funding goal"></progress>`;
  }
  function recordMeta(b) {
    return b.year ? `${b.genre} · ${b.year}` : `${b.genre} · ${b.stage}`;
  }
  function card(b) {
    return `<article class="book-card"><div class="card-art"><a aria-label="Open ${esc(b.title)}" href="${path(b)}">${plate(b)}</a>${bookmark(b, true)}</div>
      <div class="card-body"><p class="catalog-meta">${esc(recordMeta(b))}</p><h3><a href="${path(b)}">${esc(b.title)}</a></h3>
      <a class="byline" href="#author/${b.authorId}">${esc(b.author)}</a></div>
      ${b.year ? "" : `<div class="card-funding">${progress(b)}</div>`}</article>`;
  }
  function crumb(rows) {
    return `<nav class="crumb" aria-label="Breadcrumb">${rows.map(([label, href]) => (href ? `<a href="${href}">${esc(label)}</a>` : `<span aria-current="page">${esc(label)}</span>`)).join('<span class="slash" aria-hidden="true">/</span>')}</nav>`;
  }
  function heading(title, description = "") {
    return `<header class="page-heading"><h1>${esc(title)}</h1>${description ? `<p>${esc(description)}</p>` : ""}</header>`;
  }
  function homeFeature() {
    const items = allBooks().slice(0, 6);
    const b = items.find((item) => item.id === state.featureId) || items[0];
    const label = b.year ? "From the library" : "Manuscript in progress";
    return `<div class="feature-spread">
      <a class="feature-plate" href="${path(b)}" aria-label="Open ${esc(b.title)}">${plate(b)}</a>
      <div class="feature-copy"><p class="section-caption">${label}</p><h3><a href="${path(b)}">${esc(b.title)}</a></h3>
        <a class="feature-author" href="#author/${b.authorId}">${esc(b.author)}</a>
        <p class="feature-pitch">${esc(b.pitch)}</p>
        ${b.year ? `<dl class="edition-line"><div><dt>First book edition</dt><dd>${b.year}</dd></div><div><dt>Genre</dt><dd>${esc(b.genre)}</dd></div></dl>` : `<div class="feature-funding">${progress(b)}</div>`}
        <a class="button dark-button" href="#read/${b.id}/1">Read an excerpt</a></div></div>
      ${items.length > 1 ? `<div class="feature-selector" role="group" aria-label="Choose a book for the reading table">${items.map((item) => `<button type="button" data-action="feature" data-id="${item.id}" aria-pressed="${item.id === b.id}">${esc(item.title)}</button>`).join("")}</div>` : ""}`;
  }
  function fillCatalog() {
    const box = document.querySelector("#catalog-grid");
    if (!box) return;
    const query = state.search.trim().toLocaleLowerCase();
    const list = allBooks().filter(
      (b) =>
        (!state.genre || b.genre === state.genre) &&
        [b.title, b.author].some((value) => value.toLocaleLowerCase().includes(query)),
    );
    const groups = [
      ["Manuscripts in progress", list.filter((b) => !b.year)],
      ["From the library", list.filter((b) => b.year)],
    ];
    box.innerHTML =
      groups
        .filter(([, books]) => books.length)
        .map(
          ([label, books]) =>
            `<section class="catalog-group"><h2>${label}</h2><div class="catalog-grid">${books.map(card).join("")}</div></section>`,
        )
        .join("") ||
      '<div class="no-results"><h2>No titles found</h2><p>Try another title, author or genre.</p><button class="text-link" data-action="clear-filters">Clear filters</button></div>';
    document.querySelector("#catalog-count").textContent =
      `${list.length} ${list.length === 1 ? "title" : "titles"}`;
  }
  function catalogPage() {
    const genres = [...new Set(allBooks().map((b) => b.genre))].sort();
    return `<div class="wrap inner-page">${heading("The collection", "Read manuscripts from independent writers and selections from the Prologue library.")}
      <form class="catalog-filters" role="search" id="catalog-form"><label class="filter-field"><span>Title or author</span><input id="catalog-search" type="search" value="${esc(state.search)}" placeholder="Search the collection" autocomplete="off"></label>
      <label class="filter-field"><span>Genre</span><span class="plain-select"><select id="genre-filter"><option value="">All genres</option>${genres.map((g) => `<option ${g === state.genre ? "selected" : ""}>${esc(g)}</option>`).join("")}</select>${icon("down", "chevron")}</span></label></form>
      <p class="results-heading" id="catalog-count" role="status"></p><div class="catalog-sections" id="catalog-grid"></div>
      ${cloud.state.catalogStatus === "unopened" ? '<p class="connection-note">Author campaigns have not opened yet. <a class="text-link" href="#writers">Read the submission guidelines</a>.</p>' : cloud.state.catalogStatus === "unavailable" ? '<p class="connection-note">Author campaigns are temporarily unavailable. <button class="text-link" data-action="refresh-catalog">Try again</button></p>' : ""}</div>`;
  }
  function sourceFor(b) {
    if (b.year) return readingSamples[b.shelfKey];
    return {
      title: b.title,
      author: b.author,
      parts: [{ heading: "Manuscript excerpt", paragraphs: b.chapter.split(/\n\s*\n/).filter(Boolean) }],
    };
  }
  function reader(b, pos) {
    const src = sourceFor(b),
      idx = Math.min(src.parts.length, Math.max(1, Math.trunc(Number(pos)) || 1)),
      part = src.parts[idx - 1];
    const next =
      idx < src.parts.length
        ? `<a class="button secondary" href="#read/${b.id}/${idx + 1}">Next excerpt</a>`
        : b.year
          ? `<a class="button secondary" href="${src.url}">Read the complete edition</a>`
          : `<a class="button primary" href="${path(b)}/funding">Read the funding plan</a>`;
    return `<div class="wrap inner-page reader-page">${crumb([["Collection", "#manuscripts"], [b.title, path(b)], ["Reader"]])}
      <div class="reader-tools"><label class="select-control"><span class="sr-only">Choose excerpt</span><select id="chapter-choice" data-id="${b.id}">${src.parts.map((p, i) => `<option value="${i + 1}" ${idx === i + 1 ? "selected" : ""}>${esc(p.heading)}</option>`).join("")}</select>${icon("down", "chevron")}</label><div class="type-controls" role="group" aria-label="Text size"><button data-action="type" data-step="-1" aria-label="Decrease text size" ${state.type === 0 ? "disabled" : ""}>A−</button><button data-action="type" data-step="1" aria-label="Increase text size" ${state.type === 2 ? "disabled" : ""}>A+</button></div></div>
      <article class="reading-copy" data-size="${state.type}"><header><p class="catalog-meta">${esc(src.title)}</p><h1>${esc(part.heading)}</h1><a class="byline" href="#author/${b.authorId}">${esc(src.author)}</a></header><div class="reading-text">${part.paragraphs.map((p) => `<p>${esc(p)}</p>`).join("")}</div>
      ${b.year ? `<p class="source-credit">Text from the public-domain <a class="text-link" href="${src.url}">Standard Ebooks edition</a>.</p>` : ""}<nav class="reader-bottom"><a class="text-link" href="${path(b)}">Back to the book</a>${next}</nav></article></div>`;
  }
  function updatesContent(b) {
    const rows = updateCache.get(b.id);
    if (!rows) return '<p role="status">Loading updates…</p>';
    if (typeof rows === "string")
      return `<p>${esc(rows)} <button class="text-link" data-action="reload-updates">Try again</button></p>`;
    return rows.length
      ? `<div class="update-list">${rows.map((r) => `<article><p class="catalog-meta">${esc(date(r.created_at))}</p><h3>${esc(r.title)}</h3><p class="white-space">${esc(r.body)}</p></article>`).join("")}</div>`
      : "<p>The writer has not posted an update yet.</p>";
  }
  async function loadUpdates(b) {
    if (!b || b.year) return;
    const tick = ++updateToken;
    try {
      updateCache.set(b.id, await cloud.updates(b.id));
    } catch (e) {
      updateCache.set(b.id, cloud.errorText(e));
    }
    if (tick === updateToken && current()[1] === b.id && current()[2] === "updates") render(false);
  }
  function fundingText(b) {
    return `<h2>The funding plan</h2><p class="white-space">${esc(b.ask)}</p>${ledger([
      ["Main expense", b.purpose],
      ["Funding goal", money(b.goal)],
    ])}
      <p>The writer receives confirmed gifts even if the campaign falls short of its goal. Prologue takes 5% of each gift. Stripe processing also comes out of the author’s share.</p><a class="text-link" href="./legal.html#fees">Fees and payouts</a>`;
  }
  function giftPanel(b) {
    const active = ["live", "test"].includes(b.mode);
    return `<aside class="funding-box"><h2>Support this manuscript</h2>${progress(b)}<p class="funding-count">${count(b.gifts)} ${b.gifts === 1 ? "gift" : "gifts"} received</p>
      ${active ? `<button class="button primary full" type="button" data-action="donate" data-id="${b.id}">${b.mode === "test" ? "Open test checkout" : "Give to " + esc(b.author)}</button>` : "<p>Donations are currently closed.</p>"}
      <p class="fine">${b.mode === "test" ? "Stripe is in test mode. No money is collected. " : ""}<a class="text-link" href="./legal.html#giving">Giving disclosures</a></p></aside>`;
  }
  function book(b, tab = "overview") {
    const source = sourceFor(b);
    const tabs = [
      ["overview", "Overview"],
      ["chapters", "Excerpts"],
      ...(b.year
        ? []
        : [
            ["funding", "Funding plan"],
            ["updates", "Writer updates"],
          ]),
    ];
    if (!tabs.some(([key]) => key === tab)) tab = "overview";
    let panel;
    if (tab === "chapters")
      panel = `<h2>Read the pages</h2><div class="chapter-list">${source.parts.map((p, i) => `<a href="#read/${b.id}/${i + 1}">${icon("book")}<span>${esc(p.heading)}</span><span class="chapter-meta">Excerpt ${i + 1}</span></a>`).join("")}</div>`;
    else if (tab === "funding") panel = fundingText(b);
    else if (tab === "updates") panel = `<h2>Writer updates</h2>${updatesContent(b)}`;
    else
      panel = `<h2>About the ${b.year ? "book" : "manuscript"}</h2><p class="white-space">${esc(b.synopsis || b.pitch)}</p><h3>About the author</h3><p>${esc(b.bio || `${b.author} is working on ${b.title}.`)}</p><a class="text-link" href="#author/${b.authorId}">Author profile</a>`;
    const aside = b.year
      ? `<aside class="paper-panel"><h2>Edition details</h2>${ledger([
          ["First book edition", String(b.year)],
          ["Genre", b.genre],
          ["Reading text", "Standard Ebooks"],
        ])}<a class="text-link" href="${source.url}">Read the full book</a><a class="text-link edition-source" href="${b.editionSource}">${b.editionSourceLabel}</a></aside>`
      : giftPanel(b);
    return `<div class="wrap inner-page book-page">${crumb([["Collection", "#manuscripts"], [b.title]])}<section class="book-intro">${plate(b, "detail-art")}<div><p class="catalog-meta">${esc(recordMeta(b))}</p><h1>${esc(b.title)}</h1><a class="author-line" href="#author/${b.authorId}">${esc(b.author)}</a><p class="book-deck">${esc(b.pitch)}</p><div class="actions"><a class="button primary" href="#read/${b.id}/1">Read an excerpt</a>${bookmark(b)}</div></div></section>
      <div class="detail-columns"><div><nav class="detail-nav" aria-label="Book sections">${tabs.map(([id, label]) => `<a href="${path(b) + (id === "overview" ? "" : "/" + id)}" ${tab === id ? 'aria-current="page"' : ""}>${label}</a>`).join("")}</nav><div class="prose detail-panel">${panel}</div></div>${aside}</div></div>`;
  }
  function authors() {
    return `<div class="wrap inner-page">${heading("Authors", "Find a writer and read their work.")}<label class="field author-search"><span>Search authors</span><input id="author-search" type="search" value="${esc(state.authorSearch)}" placeholder="Name or title"></label><div id="author-results" class="directory"></div></div>`;
  }
  function fillAuthors() {
    const container = document.querySelector("#author-results");
    if (!container) return;
    const term = state.authorSearch.trim().toLocaleLowerCase(),
      matches = allBooks().filter((b) => (b.author + " " + b.title).toLocaleLowerCase().includes(term));
    const unique = new Map();
    for (const b of matches) if (!unique.has(b.authorId)) unique.set(b.authorId, b);
    container.innerHTML =
      [...unique.values()]
        .sort((a, b) => a.author.localeCompare(b.author))
        .map(
          (b) =>
            `<article><a class="author-cover" href="#author/${b.authorId}" aria-label="${esc(b.author)}">${plate(b)}</a><div><p class="catalog-meta">${esc(b.genre)}</p><h2><a href="#author/${b.authorId}">${esc(b.author)}</a></h2><p>${esc(b.bio || b.pitch)}</p></div><a class="text-link" href="#author/${b.authorId}">View profile</a></article>`,
        )
        .join("") || "<p>No authors match that search.</p>";
  }
  function author(b) {
    const books = allBooks().filter((item) => item.authorId === b.authorId);
    return `<div class="wrap inner-page">${crumb([["Authors", "#authors"], [b.author]])}<header class="author-heading"><h1>${esc(b.author)}</h1><div><p>${esc(b.bio || `Author of ${b.title}.`)}</p>${b.authorSource ? `<a class="text-link" href="${b.authorSource}">${esc(b.authorSourceLabel)}</a>` : ""}</div></header><section><div class="section-heading"><h2>In the collection</h2></div><div class="catalog-grid">${books.map(card).join("")}</div></section></div>`;
  }
  function shelf() {
    const keys = saved();
    return `<div class="wrap inner-page">${heading("My shelf", cloud.state.user ? "Your saved books and manuscripts." : "Books you save here stay in this browser. Sign in to keep a shelf across devices.")}
      ${!cloud.state.user ? '<a class="text-link" href="#account/sign-in/shelf">Sign in to your shelf</a>' : ""}${cloud.state.error ? `<p class="service-note">${esc(cloud.state.error)}</p>` : ""}
      <section class="desk-section"><h2>Saved books</h2>${
        keys.length
          ? `<div class="catalog-grid">${keys
              .map((id) => {
                const b = find(id);
                return b
                  ? card(b)
                  : `<article><p>This manuscript is unavailable.</p><button class="text-link" data-action="save" data-id="${esc(id)}">Remove bookmark</button></article>`;
              })
              .join("")}</div>`
          : '<p>Select the bookmark on a book to save it to this shelf.</p><a class="text-link" href="#manuscripts">Browse the collection</a>'
      }</section>
      ${cloud.state.user ? '<section class="desk-section"><h2>My gifts</h2><a class="text-link" href="#account">Open donation history</a></section>' : ""}</div>`;
  }
  function render(navigate = false) {
    const parts = current();
    const [p, id, tab] = parts;
    const active = document.activeElement;
    const activeFilter =
      !navigate && ["catalog-search", "genre-filter", "author-search"].includes(active?.id) ? active : null;
    const b = p === "author" ? allBooks().find((book) => book.authorId === id) || find(id) : find(id);
    const before = lastRoute.split("/"),
      route = parts.join("/");
    if (navigate && dialog.open) dialog.close();
    let title = "";
    if (p === "discover") {
      main.innerHTML = homeHtml;
      document.querySelector("#featured-work").innerHTML = homeFeature();
      document.querySelector("#home-questions").innerHTML = ed.questions(3);
      document.querySelector("#home-notes").innerHTML = ed.homeNotes();
      title = "Read and support independent writers";
    } else if (p === "manuscripts") {
      main.innerHTML = catalogPage();
      fillCatalog();
      title = "Collection";
    } else if (["book", "read", "author"].includes(p) && b) {
      main.innerHTML = p === "book" ? book(b, tab) : p === "read" ? reader(b, tab) : author(b);
      title = p === "author" ? b.author : b.title;
    } else if (
      ["book", "read", "author"].includes(p) &&
      !b &&
      uuid.test(id) &&
      cloud.state.catalogStatus === "loading" &&
      cloud.state.available
    ) {
      main.innerHTML = `<div class="wrap inner-page">${heading("Opening campaign", "Loading the published manuscript.")}</div>`;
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
    } else if (p === "writers") {
      main.innerHTML = ed.writers();
      title = "For writers";
    } else if (p === "apply") {
      main.innerHTML = work.application(id || "new");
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
      main.innerHTML = `<div class="wrap inner-page">${heading("Page unavailable", "This page may have moved, or the author may have paused their campaign.")}<a class="button primary" href="#manuscripts">Browse the collection</a></div>`;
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
    document.querySelectorAll("[data-account-label]").forEach((a) => {
      a.textContent = cloud.state.user ? "Account" : "Sign in";
    });
    if (navigate) {
      closeMenu();
      if (p === "book" && before[0] === p && before[1] === id)
        main.querySelector(".detail-nav [aria-current]")?.focus({ preventScroll: true });
      else {
        window.scrollTo(0, 0);
        main.focus({ preventScroll: true });
      }
    }
    if (activeFilter) {
      const replacement = document.getElementById(activeFilter.id);
      replacement?.focus({ preventScroll: true });
      if (replacement?.type === "search" && activeFilter.selectionStart !== null)
        replacement.setSelectionRange(activeFilter.selectionStart, activeFilter.selectionEnd);
    }
    lastRoute = route;
  }
  function navigate(initial = false) {
    let parts = current();
    if (parts[0] === "apply" && parts[1] && parts[1] !== "new" && !uuid.test(parts[1])) {
      history.replaceState(null, "", "#apply");
      parts = current();
    }
    void work.enter(parts);
    render(!initial);
    const b = find(parts[1]);
    if (parts[0] === "book" && parts[2] === "updates" && b && !b.year) void loadUpdates(b);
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
    if (!b || b.year || !["test", "live"].includes(b.mode)) return;
    currentGift = { b, attempt: null, attemptAmount: null };
    const test = b.mode === "test";
    dialog.innerHTML = `<form id="donation-form"><div class="dialog-top"><p>${test ? "Stripe test checkout" : "One-time gift"}</p><button type="button" class="icon-button" data-action="close-dialog" aria-label="Close donation form">${icon("close")}</button></div>
    <h2 id="donation-heading">Give to ${esc(b.author)}</h2><p class="muted">${esc(b.title)}</p><label class="field"><span>Amount in US dollars</span><span class="currency-field"><span>$</span><input id="donation-amount" name="amount" type="number" required min="1" max="10000" step=".01" value="25" inputmode="decimal"></span></label>
    <div class="preset-list" role="group" aria-label="Donation amount">${[10, 25, 50, 100].map((n) => `<button type="button" data-action="amount" data-amount="${n}" aria-pressed="${n === 25}">${money(n)}</button>`).join("")}</div>
    <div id="donation-split"></div><p class="fine">Stripe processing fees come out of the writer’s share. <a class="text-link" href="./legal.html#fees" target="_blank" rel="noopener">Fees and refunds</a></p>
    <label class="check-field"><input name="consent" type="checkbox" required><span>I am 18 or older and understand this is a personal gift. It carries no financial or publishing rights. <a class="text-link" href="./legal.html#giving" target="_blank" rel="noopener">Giving terms</a></span></label>
    <button class="button primary full" type="submit">${test ? "Continue to test checkout" : "Continue to Stripe"}</button><p data-form-message class="form-message" role="status">${test ? "No money will be collected. Use Stripe test payment details." : ""}</p></form>`;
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
    if (attempt.attemptAmount !== cents) {
      attempt.attempt = crypto.randomUUID();
      attempt.attemptAmount = cents;
    }
    form.dataset.busy = "true";
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    try {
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
    if (k === "feature") {
      state.featureId = a.dataset.id;
      const surface = document.querySelector("#featured-work");
      surface.innerHTML = homeFeature();
      surface.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    }
    if (k === "save") void toggleSave(a.dataset.id, a);
    if (k === "clear-filters") {
      Object.assign(state, { search: "", genre: "" });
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
    if (el.id === "genre-filter") {
      state.genre = el.value;
      fillCatalog();
    }
    if (el.id === "chapter-choice") location.hash = "#read/" + el.dataset.id + "/" + el.value;
    work.updateInput(el);
  });
  document.addEventListener("submit", (ev) => {
    const f = ev.target;
    if (f.id === "catalog-form") {
      ev.preventDefault();
      fillCatalog();
      return;
    }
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
      if (p === "discover") document.querySelector("#featured-work").innerHTML = homeFeature();
      else if (!dialog.open && ["book", "read", "author", "shelf", "manuscripts", "authors"].includes(p))
        render(false);
      const [, id, tab] = current(),
        b = find(id);
      if (p === "book" && tab === "updates" && b && !b.year && !updateCache.has(id)) void loadUpdates(b);
      return;
    }
    if (reason === "identity") {
      work.clearSession();
      if (dialog.open) dialog.close();
    }
    document.querySelectorAll("[data-account-label]").forEach((a) => {
      a.textContent = cloud.state.user ? "Account" : "Sign in";
    });
    if (
      ["account", "apply", "review", "support", "shelf", "receipt"].includes(p) ||
      (reason === "identity" && ["book", "author", "manuscripts"].includes(p))
    ) {
      void work.enter(current());
      render(false);
    }
  });
}

startPrologue();
