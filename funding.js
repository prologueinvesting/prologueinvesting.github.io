"use strict";

function prologueFunding({ esc, money }) {
  const steps = [
    ["writing", "Writing"],
    ["fundraising", "Fundraising"],
    ["editing", "Editing"],
    ["publishing", "Publication"],
  ];
  const cost = (cents) => money(cents / 100);

  function goal(work) {
    if (!work.goal) return null;
    const first = work.goal * 100;
    const following = (work.publicationGoal || 0) * 100;
    const received = work.raisedCents || 0;
    const second = following > 0 && received >= first;
    const target = second ? following : first;
    const raised = second ? received - first : received;
    const firstLabel = work.goalLabel || (work.purpose === "Editing" ? "An editor" : work.purpose);
    return {
      label: second ? work.publicationGoalLabel || "Publication costs" : firstLabel,
      target,
      raised,
      remaining: Math.max(0, target - raised),
      second,
      following,
      first,
    };
  }

  function figures(g) {
    return `<strong>${cost(g.raised)}</strong> <span>/ ${cost(g.target)} USD</span>`;
  }

  function phase(work) {
    if (work.site) return null;
    return work.timelineStage || (work.mode === "live" || work.raisedCents > 0 ? "fundraising" : "writing");
  }

  function summary(work) {
    const g = goal(work);
    if (!g) return `<a class="listing-goal" href="#work/${work.id}/funding">No Prologue funding goal</a>`;
    const label = work.chapters ? "Proposed goal" : g.remaining ? "Next goal" : "Goal met";
    const stage = phase(work);
    const current = steps.findIndex(([key]) => key === (stage === "released" ? "publishing" : stage));
    const strip = steps.map((_, i) => `<i${i <= current ? ' class="marked"' : ""}></i>`).join("");
    return `<a class="listing-goal" href="#work/${work.id}/funding"><span class="listing-timing"><span class="short-track" aria-hidden="true">${strip}</span><span class="sr-only">Stage: ${stage === "released" ? "Published" : steps[current][1]}. </span>${label} · ${esc(g.label)}</span><span>${figures(g)}</span></a>`;
  }

  function calendarDate(value, monthOnly = false) {
    const date = new Date(value + "T00:00:00Z");
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: monthOnly ? undefined : "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
  }

  function timeframe(work, stage) {
    if (work.site)
      return "The writer publishes this serial independently. Funding dates are unlisted here.";
    if (work.chapters)
      return work.fundingTarget || work.publicationMonth
        ? "These are Prologue’s proposed dates for this draft."
        : "The opening is available to read. Funding dates have yet to be set.";
    if (stage === "released") return "The writer has marked the finished work as published.";
    if (stage === "publishing") return "The writer is preparing the finished work for publication.";
    if (stage === "editing") return "The writer reports that editing is underway.";
    if (stage === "fundraising" && work.fundingTarget) {
      const today = new Date();
      const midnight = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
      const days = Math.round((Date.parse(work.fundingTarget + "T00:00:00Z") - midnight) / 86400000);
      if (days < 0) return "The funding target date has passed. The writer can post a revised schedule.";
      if (!days) return "The writer’s funding target falls today.";
      return `${days} ${days === 1 ? "day" : "days"} until the writer’s funding target.`;
    }
    if (stage === "fundraising")
      return "The writer is raising money for the next step. The funding period is open-ended.";
    return "The manuscript is in progress.";
  }

  function timeline(work) {
    const stage = phase(work);
    const present = steps.findIndex(([key]) => key === (stage === "released" ? "publishing" : stage));
    const marks = steps.map(([key, label], i) => {
      const current = present === i;
      const state = current ? "current" : i < present ? "past" : "ahead";
      let when = "";
      if (key === "writing" && work.listedAt) when = "Listed " + calendarDate(work.listedAt.slice(0, 10));
      if (key === "fundraising" && work.fundingTarget) when = "Target " + calendarDate(work.fundingTarget);
      if (key === "publishing" && work.publicationMonth)
        when = "Target " + calendarDate(work.publicationMonth, true);
      return `<li class="${state}"${current ? ' aria-current="step"' : ""}><span class="timeline-mark" aria-hidden="true"></span><span>${stage === "released" && current ? "Published" : label}</span>${when ? `<small>${when}</small>` : ""}</li>`;
    });
    return `<section class="work-timeline" aria-label="Funding timeline" tabindex="-1"><h2>Funding timeline</h2><ol class="timeline-track">${marks.join("")}</ol><p>${timeframe(work, stage)}</p></section>`;
  }

  function panel(work) {
    const g = goal(work);
    if (!g)
      return '<aside class="goal-box"><h2>Funding goal</h2><p>This work has no fundraising campaign on Prologue.</p></aside>';
    const heading = work.chapters
      ? "Proposed funding goal"
      : g.remaining
        ? "Next funding goal"
        : "Funding goal met";
    const action = work.chapters
      ? "<p>Gifts have not opened for this work.</p>"
      : ["live", "test"].includes(work.mode)
        ? `<button class="button primary" data-action="donate" data-id="${esc(work.id)}">${work.mode === "test" ? "Open test checkout" : "Give to " + esc(work.author)}</button>`
        : "<p>Gifts are currently closed.</p>";
    let detail = "";
    if (!g.remaining) detail = "There is no further funding goal listed.";
    else if (g.second) detail = `The first ${cost(g.first)} counts toward the original goal.`;
    else if (g.following)
      detail = `After this goal · ${esc(work.publicationGoalLabel || "Publication costs")} · ${cost(g.following)}`;
    return `<aside class="goal-box"><h2>${heading}</h2><h3>${esc(g.label)}</h3><p class="goal-figures">${figures(g)}</p>
      <progress class="funding-bar" max="${g.target}" value="${Math.min(g.raised, g.target)}" aria-label="${esc(g.label)}: ${cost(g.raised)} raised of ${cost(g.target)}"></progress>
      <p class="goal-remaining">${g.remaining ? cost(g.remaining) + " still needed" : "Target reached"}${work.chapters ? "" : ` · ${work.gifts} ${work.gifts === 1 ? "campaign gift" : "campaign gifts"}`}</p>
      ${detail ? `<p>${detail}</p>` : ""}${action}
      ${work.chapters ? "" : '<p class="fine">Amounts are before fees. <a class="text-link" href="./legal.html#giving">Giving disclosures</a></p>'}</aside>`;
  }

  return { goal, summary, timeline, panel };
}
