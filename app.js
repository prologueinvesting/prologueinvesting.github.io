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
  const path = (b) => "#work/" + b.id,
    date = (v) =>
      new Date(v).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
  function allWorks() {
    return [
      ...cloud.state.campaigns.map((row) => ({
        id: row.id,
        authorId: row.profile_id || row.id,
        title: row.title,
        author: row.pen_name,
        bio: row.bio,
        form: row.work_form || "Novel",
        genre: row.genre,
        chapterCount: Number(row.chapter_count) || 1,
        updated: row.last_chapter_at || row.published_at,
        listedAt: row.published_at,
        stage: row.stage,
        purpose: row.purpose,
        goal: row.goal,
        goalLabel: row.first_goal_name,
        publicationGoal: row.publication_goal,
        publicationGoalLabel: row.publication_goal_name,
        timelineStage: row.timeline_stage,
        fundingTarget: row.funding_target_on,
        publicationMonth: row.publication_month,
        pitch: row.pitch,
        ask: row.spending_plan,
        chapter: row.sample_text,
        raisedCents: Number(row.raised_cents),
        gifts: Number(row.gifts),
        mode: row.checkout_mode,
        feeBps: row.fee_bps,
      })),
      ...prologueFiction.map((row) => ({ ...row, chapterCount: row.chapters.length })),
      ...readingLinks,
    ];
  }
  const find = (id) => allWorks().find((b) => b.id === id);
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
    updateCache = new Map(),
    readingData = new Map();
  function announce(message) {
    const notice = document.querySelector("#notice");
    notice.textContent = message;
    notice.classList.add("is-visible");
    clearTimeout(timer);
    timer = setTimeout(() => notice.classList.remove("is-visible"), 3300);
  }
  const ed = prologueEditorial({ icon, ledger });
  const funding = prologueFunding({ esc, money });
  const work = prologueWorkspaces({ cloud, esc, icon, money, ledger, announce, render });

  function cover(b) {
    if (!b.cover) return "";
    return `<div class="book-cover cover-${esc(b.cover)}" aria-hidden="true"><span class="cover-title">${esc(b.title)}</span><span class="cover-credit">${esc(b.author)}</span></div>`;
  }
  function startLink(b, cls = "text-link") {
    const href = b.site ? b.firstUrl : `#read/${b.id}/1`;
    const label = b.site
      ? b.form === "Story"
        ? "Read the first story"
        : "Read chapter one"
      : b.chapters && b.form === "Novel"
        ? "Read chapter one"
        : "Read the opening";
    return `<a class="${cls}" href="${href}"${b.site ? ` aria-label="${label} on ${esc(b.site)}"` : ""}>${label}</a>`;
  }
  function bookmark(b, compact = false) {
    const key = b.id,
      on = saved().includes(key);
    return `<button type="button" class="${compact ? "listing-save icon-button" : "button secondary"} save-button" data-action="save" data-id="${esc(key)}" aria-label="${on ? "Remove" : "Save"} ${esc(b.title)} ${on ? "from" : "to"} my shelf" aria-pressed="${on}">${icon("bookmark")}${compact ? "" : on ? "Saved to shelf" : "Save to shelf"}</button>`;
  }
  function recordMeta(b) {
    return [b.form, b.genre, b.stage].map(esc).join(" · ");
  }
  function chapterInfo(b) {
    const chapters = count(b.chapterCount) + (b.chapterCount === 1 ? " chapter" : " chapters");
    return chapters + " on Prologue" + (b.updated ? " · Updated " + date(b.updated) : "");
  }
  function writeListing(b, compact = false, showCover = true) {
    const tag = compact ? "h3" : "h2";
    const location = b.site ? esc(b.site) : chapterInfo(b);
    return `<article class="work-listing">${showCover ? cover(b) : ""}
      <div class="work-description"><p class="catalog-meta">${recordMeta(b)}</p><${tag}><a href="${path(b)}">${esc(b.title)}</a></${tag}>
      <a class="byline" href="#author/${b.authorId}">${esc(b.author)}</a><p class="work-pitch">${esc(b.pitch)}</p>
      <div class="work-reading">${startLink(b)}<span>${location}</span></div>${funding.summary(b)}</div>${bookmark(b, true)}</article>`;
  }
  function crumb(rows) {
    return `<nav class="crumb" aria-label="Breadcrumb">${rows.map(([label, href]) => (href ? `<a href="${href}">${esc(label)}</a>` : `<span aria-current="page">${esc(label)}</span>`)).join('<span class="slash" aria-hidden="true">/</span>')}</nav>`;
  }
  function heading(title, description = "") {
    return `<header class="page-heading"><h1>${esc(title)}</h1>${description ? `<p>${esc(description)}</p>` : ""}</header>`;
  }
  function fillHome() {
    const works = allWorks();
    const first = works.find((b) => b.chapter?.trim() || b.chapters?.[0]?.body);
    const slot = document.querySelector("#opening-excerpt");
    if (first) {
      const text = (first.chapter || first.chapters[0].body).trim().split(/\n/)[0];
      const excerpt = text.length > 230 ? text.slice(0, 226).replace(/\s+\S*$/, "") + "…" : text;
      slot.innerHTML = `<figure class="opening-excerpt">${cover(first)}<div><blockquote>${esc(excerpt)}</blockquote><figcaption><a class="text-link" href="#read/${first.id}/1">${esc(first.title)} · Chapter 1</a></figcaption></div></figure>`;
    } else {
      slot.replaceChildren();
    }
    document.querySelector("#home-works").innerHTML = `<div class="home-work-grid">${works
      .slice(0, 3)
      .map((b) => writeListing(b, true, false))
      .join("")}</div>`;
  }
  const formats = [
    ["", "All works"],
    ["novels", "Novels"],
    ["stories", "Stories"],
  ];
  function selectedFormat() {
    const slug = current()[1];
    return slug === "novels" ? "Novel" : slug === "stories" ? "Story" : "";
  }
  function fillCatalog() {
    const box = document.querySelector("#catalog-results");
    if (!box) return;
    const query = state.search.trim().toLocaleLowerCase(),
      form = selectedFormat();
    const list = allWorks().filter(
      (b) =>
        (!form || b.form === form) &&
        (!state.genre || b.genre === state.genre) &&
        [b.title, b.author].some((v) => v.toLocaleLowerCase().includes(query)),
    );
    box.innerHTML =
      list.map((b) => writeListing(b)).join("") ||
      '<div class="no-results"><h2>No matching works</h2><p>Try another title, writer, form or genre.</p><button type="button" class="text-link" data-action="clear-filters">Clear filters</button></div>';
    document.querySelector("#catalog-count").textContent =
      `${list.length} ${list.length === 1 ? "work" : "works"}`;
  }
  function catalogPage() {
    const genreOptions = [...new Set(allWorks().map((b) => b.genre))].sort();
    const slug = selectedFormat() ? current()[1] : "";
    return `<div class="wrap inner-page browse-page">${heading("Novels and stories")}
      <nav class="browse-tabs" aria-label="Browse by form">${formats.map(([id, label]) => `<a href="#browse${id ? "/" + id : ""}" ${slug === id ? 'aria-current="page"' : ""}>${label}</a>`).join("")}</nav>
      <form class="catalog-filters" id="catalog-form" role="search"><label class="filter-field"><span>Title or author</span><input id="catalog-search" type="search" value="${esc(state.search)}" placeholder="Search novels and stories" autocomplete="off"></label>
      <label class="filter-field"><span>Genre</span><span class="plain-select"><select id="genre-filter"><option value="">All genres</option>${genreOptions.map((g) => `<option ${state.genre === g ? "selected" : ""}>${esc(g)}</option>`).join("")}</select>${icon("down", "chevron")}</span></label></form>
      <p class="results-heading" id="catalog-count" role="status"></p><div class="work-list" id="catalog-results"></div>
      ${cloud.state.catalogStatus === "unavailable" ? '<p class="connection-note">Work hosted on Prologue is temporarily unavailable. <button class="text-link" data-action="refresh-catalog">Try again</button></p>' : ""}</div>`;
  }

  function indexKey(b) {
    return b.id + "/list/" + b.chapterCount;
  }
  function chapterList(b) {
    return (
      b.chapters || [{ id: "1", title: "Opening pages" }, ...(readingData.get(indexKey(b))?.value || [])]
    );
  }
  function fetchReading(key, request, retry) {
    const existing = readingData.get(key);
    if (existing && !(retry && existing.error)) return existing.promise;
    const item = {};
    readingData.set(key, item);
    item.promise = request().then(
      (value) => {
        item.value = value;
      },
      (e) => {
        item.error = cloud.errorText(e);
      },
    );
    return item.promise;
  }
  async function loadChapters(b, key, retry = false) {
    if (!b || b.site || b.chapters || b.chapterCount <= 1) return;
    const pending = [fetchReading(indexKey(b), () => cloud.chapters(b.id), retry)];
    if (uuid.test(key)) pending.push(fetchReading(b.id + "/" + key, () => cloud.chapter(b.id, key), retry));
    await Promise.all(pending);
    const [page, id] = current();
    if ((page === "read" || page === "work") && id === b.id) render(false);
  }
  function readingStatus(message) {
    return message
      ? `<p role="status">${esc(message)} <button class="text-link" data-action="reload-chapters">Try again</button></p>`
      : '<p role="status">Loading chapters…</p>';
  }
  function chaptersPanel(b) {
    const rows = chapterList(b),
      result = readingData.get(indexKey(b));
    return `<h2>Chapters</h2><div class="chapter-list">${rows.map((c, i) => `<a href="#read/${b.id}/${c.id}"><span class="chapter-number">${i + 1}</span><span>${esc(c.title)}</span>${c.created_at ? `<span class="chapter-meta">${date(c.created_at)}</span>` : ""}</a>`).join("")}</div>
      ${!b.chapters && b.chapterCount > 1 && !result?.value ? readingStatus(result?.error) : ""}`;
  }
  function reader(b, key = "1") {
    if (b.site) return linkedWork(b);
    const rows = chapterList(b),
      pos = rows.findIndex((c) => c.id === key),
      entry = rows[pos],
      meta = readingData.get(indexKey(b));
    const data = readingData.get(b.id + "/" + key);
    const body = b.chapters ? entry?.body : key === "1" ? b.chapter : data?.value?.body;
    const chrome = crumb([["Browse", "#browse"], [b.title, path(b)], ["Reader"]]);
    if (!entry || !body) {
      const failure = meta?.error || data?.error;
      const loading =
        !b.chapters && b.chapterCount > 1 && (!meta?.value || (entry && data?.value === undefined));
      const message = failure || loading ? readingStatus(failure) : "<p>This chapter is unavailable.</p>";
      return `<div class="wrap inner-page reader-page">${chrome}<h1>${esc(b.title)}</h1>${message}<a class="text-link" href="${path(b)}">Back to chapters</a></div>`;
    }
    const next = rows[pos + 1],
      prev = rows[pos - 1];
    return `<div class="wrap inner-page reader-page">${chrome}
      <div class="reader-tools"><label class="select-control"><span class="sr-only">Choose a chapter</span><select id="chapter-choice" data-id="${b.id}">${rows.map((c, i) => `<option value="${c.id}" ${c.id === key ? "selected" : ""}>${i + 1}. ${esc(c.title)}</option>`).join("")}</select>${icon("down", "chevron")}</label><div class="type-controls" role="group" aria-label="Text size"><button data-action="type" data-step="-1" aria-label="Decrease text size" ${state.type === 0 ? "disabled" : ""}>A−</button><button data-action="type" data-step="1" aria-label="Increase text size" ${state.type === 2 ? "disabled" : ""}>A+</button></div></div>
      <article class="reading-copy" data-size="${state.type}"><header><p class="catalog-meta">${esc(b.title)} · Chapter ${pos + 1}</p><h1>${esc(entry.title)}</h1><a class="byline" href="#author/${b.authorId}">${esc(b.author)}</a></header>
      <div class="reading-text">${body
        .split(/\n\s*\n/)
        .filter(Boolean)
        .map((paragraph) => `<p>${esc(paragraph)}</p>`)
        .join("")}</div>
      ${!b.chapters && b.chapterCount > 1 && !meta?.value ? readingStatus(meta?.error) : ""}
      <nav class="reader-bottom" aria-label="Chapter navigation"><a class="text-link" href="${prev ? `#read/${b.id}/${prev.id}` : path(b)}">${prev ? "Previous chapter" : "All chapters"}</a>
      ${next ? `<a class="button secondary" href="#read/${b.id}/${next.id}">Next chapter</a>` : b.chapters ? '<a class="button secondary" href="#browse">Browse novels and stories</a>' : b.chapterCount === 1 || meta?.value ? `<a class="button primary" href="${path(b)}/funding">Read the funding plan</a>` : ""}</nav></article></div>`;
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
    if (!b || b.site) return;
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
      [b.goalLabel || "First funding goal", money(b.goal)],
      ...(b.publicationGoal
        ? [[b.publicationGoalLabel || "Additional publication goal", money(b.publicationGoal)]]
        : []),
    ])}
      <p>The writer receives confirmed gifts even if the campaign falls short of its goal. Prologue takes 5% of each gift. Stripe processing also comes out of the author’s share.</p><a class="text-link" href="./legal.html#fees">Fees and payouts</a>`;
  }
  function workPage(b, sections) {
    return `<div class="wrap inner-page book-page">${crumb([["Browse", "#browse"], [b.title]])}<section class="book-intro"><div><p class="catalog-meta">${recordMeta(b)}</p><h1>${esc(b.title)}</h1><a class="author-line" href="#author/${b.authorId}">${esc(b.author)}</a><p class="book-deck">${esc(b.pitch)}</p><div class="actions">${startLink(b, "button primary")}${bookmark(b)}</div>
    <p class="reading-host">${b.site ? "Read on " + esc(b.site) : chapterInfo(b)}</p></div>${cover(b)}</section>
    <div class="work-body">${funding.timeline(b)}${funding.panel(b)}<div class="work-sections">${sections}</div></div></div>`;
  }
  function linkedWork(b) {
    const story = b.form === "Story",
      index = story ? "All stories" : "All chapters";
    return workPage(
      b,
      `<div class="linked-chapters"><h2>${story ? "Stories" : "Chapters"}</h2>
      <div class="chapter-list"><a href="${b.firstUrl}"><span>${esc(b.firstTitle)}</span><span class="chapter-meta">${b.firstLabel}</span></a><a href="${b.indexUrl}">${index}<span class="chapter-meta">Writer’s index</span></a></div><p class="work-footnote"><a class="text-link" href="${b.authorUrl}">Visit the writer’s site</a></p></div>`,
    );
  }
  function book(b, tab = "chapters") {
    if (b.site) return linkedWork(b);
    if (b.chapters) {
      const other = prologueFiction.filter((w) => w.id !== b.id);
      return workPage(
        b,
        `<section>${chaptersPanel(b)}</section><p class="work-footnote">More by Prologue · ${other.map((w) => `<a class="text-link" href="${path(w)}">${esc(w.title)}</a>`).join(", ")}</p>`,
      );
    }
    const tabs = [
      ["chapters", "Chapters"],
      ["funding", "Funding plan"],
      ["updates", "Writer updates"],
    ];
    if (!tabs.some(([id]) => id === tab)) tab = "chapters";
    const panel =
      tab === "funding"
        ? fundingText(b)
        : tab === "updates"
          ? `<h2>Writer updates</h2>${updatesContent(b)}`
          : chaptersPanel(b);
    return workPage(
      b,
      `<nav class="detail-nav" aria-label="Work sections">${tabs.map(([id, label]) => `<a href="${path(b)}${id === "chapters" ? "" : "/" + id}" ${id === tab ? 'aria-current="page"' : ""}>${label}</a>`).join("")}</nav><div class="prose detail-panel">${panel}</div>`,
    );
  }
  function authors() {
    return `<div class="wrap inner-page">${heading("Authors", "Find the writer behind a novel or story.")}<label class="field author-search"><span>Search authors</span><input id="author-search" type="search" value="${esc(state.authorSearch)}" placeholder="Name or title"></label><div id="author-results" class="directory"></div></div>`;
  }
  function fillAuthors() {
    const container = document.querySelector("#author-results");
    if (!container) return;
    const query = state.authorSearch.trim().toLocaleLowerCase();
    const entries = new Map();
    for (const b of allWorks()) {
      if (
        [b.author, b.title].some((s) => s.toLocaleLowerCase().includes(query)) &&
        !entries.has(b.authorId)
      )
        entries.set(b.authorId, b);
    }
    container.innerHTML =
      [...entries.values()]
        .sort((a, b) => a.author.localeCompare(b.author))
        .map(
          (b) =>
            `<article><div><p class="catalog-meta">${esc(b.genre)}</p><h2><a href="#author/${b.authorId}">${esc(b.author)}</a></h2><p>${b.bio ? esc(b.bio) : `Writes <a class="text-link" href="${path(b)}">${esc(b.title)}</a>.`}</p></div><a class="text-link" href="#author/${b.authorId}">View works</a></article>`,
        )
        .join("") || "<p>No authors match that search.</p>";
  }
  function author(b) {
    const works = allWorks().filter((item) => item.authorId === b.authorId);
    return `<div class="wrap inner-page">${crumb([["Authors", "#authors"], [b.author]])}<header class="author-heading"><h1>${esc(b.author)}</h1><div>${b.bio ? `<p>${esc(b.bio)}</p>` : ""}${b.authorUrl ? `<a class="text-link" href="${b.authorUrl}">Writer’s website</a>` : ""}</div></header><section><div class="section-heading"><h2>Novels and stories</h2></div><div class="work-list">${works.map((w) => writeListing(w, true)).join("")}</div></section></div>`;
  }
  function shelf() {
    const keys = saved();
    return `<div class="wrap inner-page">${heading("My shelf", cloud.state.user ? "Your saved novels and stories." : "Works you save here stay in this browser. Sign in to keep a shelf across devices.")}
      ${!cloud.state.user ? '<a class="text-link" href="#account/sign-in/shelf">Sign in to your shelf</a>' : ""}${cloud.state.error ? `<p class="service-note">${esc(cloud.state.error)}</p>` : ""}
      <section class="desk-section"><h2>Saved works</h2>${
        keys.length
          ? `<div class="work-list">${keys
              .map((id) => {
                const b = find(id);
                return b
                  ? writeListing(b, true)
                  : `<article class="unavailable-work"><p>This work is no longer available.</p><button class="text-link" data-action="save" data-id="${esc(id)}">Remove bookmark</button></article>`;
              })
              .join("")}</div>`
          : '<p>Choose the bookmark beside a novel or story to save it here.</p><a class="text-link" href="#browse">Browse novels and stories</a>'
      }</section>
      ${cloud.state.user ? '<section class="desk-section"><h2>My gifts</h2><a class="text-link" href="#account">Open donation history</a></section>' : ""}</div>`;
  }
  function render(navigate = false) {
    const parts = current();
    const [p, id, tab] = parts;
    const active = document.activeElement;
    const previousWork = main.querySelector(".book-page");
    const activeFilter =
      !navigate && ["catalog-search", "genre-filter", "author-search"].includes(active?.id) ? active : null;
    const b = p === "author" ? allWorks().find((book) => book.authorId === id) || find(id) : find(id);
    const before = lastRoute.split("/"),
      route = parts.join("/");
    if (navigate && dialog.open) dialog.close();
    let title = "";
    if (p === "discover") {
      main.innerHTML = homeHtml;
      fillHome();
      document.querySelector("#home-questions").innerHTML = ed.questions(3);
      document.querySelector("#home-notes").innerHTML = ed.homeNotes();
      title = "Read and support independent writers";
    } else if (p === "browse") {
      main.innerHTML = catalogPage();
      fillCatalog();
      title = "Novels and stories";
    } else if (["work", "read", "author"].includes(p) && b) {
      main.innerHTML = p === "work" ? book(b, tab) : p === "read" ? reader(b, tab) : author(b);
      title = p === "author" ? b.author : b.title;
      if (p === "read" && !b.site) {
        const chapter = chapterList(b).find((row) => row.id === (tab || "1"));
        if (chapter) title = chapter.title + " | " + b.title;
      }
    } else if (
      ["work", "read", "author"].includes(p) &&
      !b &&
      uuid.test(id) &&
      cloud.state.catalogStatus === "loading" &&
      cloud.state.available
    ) {
      main.innerHTML = `<div class="wrap inner-page">${heading("Loading the work")}</div>`;
      title = "Loading the work";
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
      main.innerHTML = `<div class="wrap inner-page">${heading("Page unavailable", "This work may have moved or its author may have paused publication.")}<a class="button primary" href="#browse">Browse novels and stories</a></div>`;
      title = "Page unavailable";
    }
    document.title = title + " | Prologue";
    const activeNav =
      {
        work: "browse",
        read: "browse",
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
      if (p === "work" && before[0] === p && before[1] === id)
        main.querySelector(".detail-nav [aria-current]")?.focus({ preventScroll: true });
      else {
        window.scrollTo(0, 0);
        main.focus({ preventScroll: true });
      }
    }
    if (
      p === "work" &&
      b &&
      tab === "funding" &&
      (!previousWork || (navigate && (before[0] !== p || before[1] !== id)))
    ) {
      const timeline = main.querySelector(".work-timeline");
      timeline.focus({ preventScroll: true });
      timeline.scrollIntoView({ block: "start" });
    }
    if (activeFilter) {
      const replacement = document.getElementById(activeFilter.id);
      replacement?.focus({ preventScroll: true });
      if (replacement?.type === "search" && activeFilter.selectionStart !== null)
        replacement.setSelectionRange(activeFilter.selectionStart, activeFilter.selectionEnd);
    }
    lastRoute = route;
  }
  function loadRouteContent(parts) {
    const [page, id, tab] = parts,
      b = find(id);
    if (!b || b.site || b.chapters) return;
    if (page === "work" && tab === "updates") void loadUpdates(b);
    else if (page === "read" || (page === "work" && (!tab || ["overview", "chapters"].includes(tab))))
      void loadChapters(b, page === "read" ? tab : null);
  }
  function navigate(initial = false) {
    let parts = current();
    const aliases = { manuscripts: "browse", book: "work" };
    if (Object.hasOwn(aliases, parts[0])) {
      parts[0] = aliases[parts[0]];
      history.replaceState(null, "", "#" + parts.join("/"));
    }
    if (parts[0] === "apply" && parts[1] && parts[1] !== "new" && !uuid.test(parts[1])) {
      history.replaceState(null, "", "#apply");
      parts = current();
    }
    void work.enter(parts);
    render(!initial);
    loadRouteContent(parts);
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
    if (!b || b.site || !["test", "live"].includes(b.mode)) return;
    currentGift = { b, attempt: null, attemptAmount: null };
    const test = b.mode === "test";
    dialog.innerHTML = `<form id="donation-form"><div class="dialog-top"><p>${test ? "Stripe test checkout" : "One-time gift"}</p><button type="button" class="icon-button" data-action="close-dialog" aria-label="Close donation form">${icon("close")}</button></div>
    <h2 id="donation-heading">Give to ${esc(b.author)}</h2><p class="muted">${esc(b.title)}</p><p class="gift-purpose">Funding goal · ${esc(funding.goal(b).label)}</p><details class="gift-budget"><summary>The writer’s budget</summary><p class="white-space">${esc(b.ask)}</p></details><label class="field"><span>Amount in US dollars</span><span class="currency-field"><span>$</span><input id="donation-amount" name="amount" type="number" required min="1" max="10000" step=".01" value="25" inputmode="decimal"></span></label>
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
    if (k === "save") void toggleSave(a.dataset.id, a);
    if (k === "clear-filters") {
      Object.assign(state, { search: "", genre: "" });
      if (selectedFormat()) location.hash = "#browse";
      else render(false);
    }
    if (k === "refresh-catalog") void cloud.catalog().then(() => render(false));
    if (k === "reload-chapters") {
      const [page, id, key] = current();
      void loadChapters(find(id), page === "read" ? key : null, true);
    }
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
      if (p === "discover") fillHome();
      else if (!dialog.open && ["work", "read", "author", "shelf", "browse", "authors"].includes(p))
        render(false);
      loadRouteContent(current());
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
      (reason === "identity" && ["work", "author", "browse"].includes(p))
    ) {
      void work.enter(current());
      render(false);
    }
  });
}

startPrologue();
