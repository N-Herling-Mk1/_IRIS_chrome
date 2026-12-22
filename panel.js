// IRIS v2.0 - side panel tab list. Live chrome.* data only.
//   - THIS window / ALL windows (every normal window of this Chrome profile)
//   - current tab pinned on top + highlighted (unless searching)
//   - search ranks tabs by text similarity (title > domain > url, fuzzy fallback)
//   (MIN / embedded rail removed in v2.0)
"use strict";

const $ = (id) => document.getElementById(id);
const WCOL = ["#00e5ff", "#ffaa00", "#ff4fd8", "#39ff88", "#ff5a1f", "#9d7bff", "#4fa8ff", "#ffe14f"];
const GCOL = { grey: "#9aa0a6", blue: "#4f8cff", red: "#ff4b4b", yellow: "#ffd23f", green: "#3ddc84",
               pink: "#ff6fb5", purple: "#b47cff", cyan: "#3fe0f0", orange: "#ff9a3c" };

const S = {
  winId: null,          // window this panel is docked in
  scope: "this",        // "this" | "all"
  terms: [], phrase: "",
  wins: [],             // ordered: this window first
  groups: new Map(),
  wColor: new Map(),
  wNum: new Map(),
  rows: [],             // tabs in render order (for Enter = top hit)
};

/* ---------- helpers ---------- */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const favCache = (url) => chrome.runtime.getURL("/_favicon/?pageUrl=" + encodeURIComponent(url || "") + "&size=32");
function host(url) { try { return new URL(url).hostname || url.split(":")[0]; } catch { return ""; } }
function ago(ms) {
  if (!ms) return "";
  const s = (Date.now() - ms) / 1000;
  return s < 60 ? Math.floor(s) + "s" : s < 3600 ? Math.floor(s / 60) + "m" : s < 86400 ? Math.floor(s / 3600) + "h" : Math.floor(s / 86400) + "d";
}
// DSEG7: "!" is a blank digit cell of the same width -> numbers right-aligned, box never shifts
const seg = (n, w) => String(n).padStart(w, "!");
function setStatus(msg, err = false) { const el = $("status"); el.textContent = msg; el.className = err ? "err" : ""; }
const url = (t) => t.pendingUrl || t.url || "";

/* ---------- relevance ---------- */
// subsequence match: "gthb" ~ "github"
function fuzzy(q, s) {
  if (q.length < 3) return false;
  let i = 0;
  for (const c of s) if (c === q[i] && ++i === q.length) return true;
  return false;
}
function score(t) {
  const title = (t.title || "").toLowerCase(), u = url(t).toLowerCase(), dom = host(url(t)).toLowerCase();
  const words = title.split(/[^\p{L}\p{N}]+/u);
  let s = 0, hits = 0;
  for (const q of S.terms) {
    let b = 0;
    if (words.includes(q)) b = 4;
    else if (words.some((w) => w.startsWith(q))) b = 3;
    else if (title.includes(q)) b = 2.5;
    else if (dom.includes(q)) b = 2;
    else if (u.includes(q)) b = 1;
    else if (fuzzy(q, title) || fuzzy(q, dom)) b = 0.5;
    if (b) hits++;
    s += b;
  }
  if (!hits) return 0;
  if (S.terms.length > 1 && title.includes(S.phrase)) s += 3;     // whole phrase in title
  return s * Math.pow(hits / S.terms.length, 2);                   // reward covering every term
}

/* ---------- data ---------- */
async function load() {
  const [wins, groups] = await Promise.all([
    chrome.windows.getAll({ populate: true, windowTypes: ["normal"] }),
    chrome.tabGroups.query({}),
  ]);
  wins.sort((a, b) => (b.id === S.winId) - (a.id === S.winId));   // this window first
  S.wins = wins;
  S.groups = new Map(groups.map((g) => [g.id, g]));
  wins.forEach((w, i) => {
    if (!S.wColor.has(w.id)) S.wColor.set(w.id, WCOL[S.wColor.size % WCOL.length]);
    S.wNum.set(w.id, i + 1);
  });
  render();
}
let timer = null;
const refresh = () => { clearTimeout(timer); timer = setTimeout(() => load().catch(fail), 100); };
function fail(e) { setStatus("READ FAILED: " + e.message, true); console.error("[IRIS]", e); }

/* ---------- render ---------- */
function tags(t) {
  const g = t.groupId >= 0 ? S.groups.get(t.groupId) : null, out = [];
  if (t.pinned) out.push('<b class="tg pin">PIN</b>');
  if (t.audible) out.push('<b class="tg aud">AUD</b>');
  if (t.mutedInfo?.muted) out.push('<b class="tg aud">MUTE</b>');
  if (t.status === "loading") out.push('<b class="tg ld">LOAD</b>');
  if (t.discarded) out.push('<b class="tg zz">SLEEP</b>');
  if (t.incognito) out.push('<b class="tg inc">INCOG</b>');
  if (g) out.push(`<b class="tg grp" style="background:${GCOL[g.color] || "#888"}">${esc(g.title || "GROUP")}</b>`);
  return out.join("");
}
function winBadge(t) {
  return S.scope === "all" ? `<b class="wb" style="--wc:${S.wColor.get(t.windowId)}">W${S.wNum.get(t.windowId)}</b>` : "";
}
function tile(t, { current = false, rel = 0 } = {}) {
  const u = url(t), icon = t.favIconUrl || favCache(u);
  const cls = ["tile"];
  if (current) cls.push("current");
  else if (t.active) cls.push("active");
  const num = String(t.index + 1).padStart(2, "0");
  const relBar = rel ? `<i class="rel" style="width:${Math.round(rel * 100)}%"></i>` : "";
  const head = `<div class="tile ${cls.slice(1).join(" ")}" data-id="${t.id}" data-win="${t.windowId}" `
    + `style="--wc:${S.wColor.get(t.windowId)}" title="${esc((t.title || "") + "\n" + u)}">`
    + `<span class="idx">${num}</span><img src="${esc(icon)}" data-fb="${esc(favCache(u))}" alt="">`;
  return head
    + `<div class="t">${esc(t.title || u)}</div>`
    + `<div class="u">${esc(u)}</div>`
    + `<div class="m">${winBadge(t)}<span class="dom">${esc(host(u))}</span><span>ID ${t.id}</span>`
    + (t.lastAccessed ? `<span>${ago(t.lastAccessed)}</span>` : "") + tags(t) + `</div>`
    + relBar + `</div>`;
}
function whead(w, n) {
  const c = S.wColor.get(w.id);
  return `<div class="wh" style="--wc:${c}">W${S.wNum.get(w.id)}${w.id === S.winId ? " · THIS WINDOW" : ""}`
    + `${w.incognito ? " · INCOG" : ""}<span>${n}</span></div>`;
}

function render() {
  const wins = S.scope === "all" ? S.wins : S.wins.filter((w) => w.id === S.winId);
  const tabs = wins.flatMap((w) => w.tabs || []);
  const cur = (S.wins.find((w) => w.id === S.winId)?.tabs || []).find((t) => t.active);
  let h = "";
  S.rows = [];

  if (S.terms.length) {
    // search mode: rank everything in scope by similarity, current tab not pinned
    const ranked = tabs.map((t) => ({ t, s: score(t) })).filter((r) => r.s > 0)
      .sort((a, b) => b.s - a.s || (b.t.lastAccessed || 0) - (a.t.lastAccessed || 0));
    const top = ranked[0]?.s || 1;
    for (const r of ranked) { h += tile(r.t, { current: r.t === cur, rel: r.s / top }); S.rows.push(r.t); }
    if (!ranked.length) h = `<div class="empty">NO MATCH</div>`;
    setStatus(`${ranked.length} / ${tabs.length} MATCH · RANKED BY SIMILARITY · ENTER OPENS TOP`);
  } else {
    // browse mode: current tab first, then windows in order
    if (cur) { h += `<div class="sect">CURRENT</div>` + tile(cur, { current: true }); S.rows.push(cur); }
    for (const w of wins) {
      const rest = (w.tabs || []).filter((t) => t !== cur);
      if (S.scope === "all") h += whead(w, (w.tabs || []).length);
      for (const t of rest) { h += tile(t); S.rows.push(t); }
    }
    setStatus(`LIVE · ${wins.length} WINDOW${wins.length > 1 ? "S" : ""} · ${tabs.length} TABS`);
  }

  const list = $("list"), keep = list.scrollTop;
  list.innerHTML = h;
  list.scrollTop = keep;
  for (const img of list.querySelectorAll("img")) {
    img.onerror = () => { if (img.src !== img.dataset.fb) img.src = img.dataset.fb; };
  }
  $("count").textContent = seg(tabs.length, 3);
  $("wcount").textContent = seg(S.wins.length, 2);
  $("sub").textContent = S.scope === "all" ? "ALL WINDOWS" : "THIS WINDOW";
  $("scopeBtn").textContent = S.scope === "all" ? "ALL" : "THIS";
  $("scopeBtn").classList.toggle("on", S.scope === "all");
}

/* ---------- FX: CRT static + vertical bar wipe (covers MIN/MAX hand-offs) ---------- */
const FX = (() => {
  const el = $("fx"), bar = $("fxBar"), cv = $("fxNoise"), ctx = cv.getContext("2d");
  let noiseOn = false;
  function noise() {
    if (!noiseOn) return;
    const img = ctx.createImageData(cv.width, cv.height), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.random() * 255, c = Math.random() < 0.08;          // occasional cyan speckle
      d[i] = c ? 0 : v * 0.55; d[i + 1] = c ? 229 : v * 0.8; d[i + 2] = c ? 255 : v; d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    setTimeout(() => requestAnimationFrame(noise), 33);
  }
  function startNoise() { if (!noiseOn) { noiseOn = true; noise(); } }
  // p = covered fraction measured from the RIGHT edge: 1 = full cover, 0 = gone
  function set(p) {
    el.style.clipPath = `inset(0 0 0 ${(1 - p) * 100}%)`;
    bar.style.left = `calc(${(1 - p) * 100}% - 2px)`;
  }
  function run(from, to, ms) {
    return new Promise((res) => {
      el.style.display = bar.style.display = "block"; startNoise();
      const t0 = performance.now();
      const ease = (x) => 1 - Math.pow(1 - x, 3);
      (function step(t) {
        const k = Math.min(1, (t - t0) / ms);
        set(from + (to - from) * ease(k));
        if (k < 1) return requestAnimationFrame(step);
        if (to === 0) { el.style.display = bar.style.display = "none"; noiseOn = false; }
        else bar.style.display = "none";                                // fully covered: static only
        res();
      })(t0);
    });
  }
  return {
    hold() { el.style.display = "block"; set(1); startNoise(); },     // boot: static, no bar yet
    in: (ms = 220) => run(0, 1, ms),                                    // bar sweeps right->left, static behind it
    out: (ms = 300) => run(1, 0, ms),                                   // bar sweeps left->right, revealing list
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  };
})();
FX.hold();

/* ---------- actions ---------- */
async function openTab(id, winId) {
  try {
    await chrome.tabs.update(id, { active: true });
    if (winId !== S.winId) await chrome.windows.update(winId, { focused: true });
  } catch (e) { fail(e); }
}
$("list").addEventListener("click", (e) => {
  const el = e.target.closest(".tile");
  if (el) openTab(+el.dataset.id, +el.dataset.win);
});

let qTimer = null;
$("q").addEventListener("input", () => {
  clearTimeout(qTimer);
  qTimer = setTimeout(() => {
    const v = $("q").value.trim().toLowerCase();
    S.phrase = v;
    S.terms = v.split(/\s+/).filter(Boolean);
    $("list").scrollTop = 0;
    render();
  }, 100);
});
$("q").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && S.rows[0]) openTab(S.rows[0].id, S.rows[0].windowId);
  if (e.key === "Escape") { $("q").value = ""; $("q").dispatchEvent(new Event("input")); }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "/" && document.activeElement !== $("q")) { e.preventDefault(); $("q").focus(); $("q").select(); }
});

$("scopeBtn").onclick = () => {
  S.scope = S.scope === "all" ? "this" : "all";
  chrome.storage.local.set({ scope: S.scope });
  render();
};

/* ---------- live events ---------- */
for (const ev of [chrome.tabs.onCreated, chrome.tabs.onRemoved, chrome.tabs.onUpdated, chrome.tabs.onActivated,
                  chrome.tabs.onMoved, chrome.tabs.onAttached, chrome.tabs.onDetached, chrome.tabs.onReplaced,
                  chrome.windows.onCreated, chrome.windows.onRemoved,
                  chrome.tabGroups.onUpdated, chrome.tabGroups.onRemoved]) {
  ev.addListener(refresh);
}

/* ---------- clock ---------- */
function tick() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  $("time").textContent = `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  $("date").textContent = d.toLocaleDateString([], { month: "short", day: "2-digit" }).toUpperCase();
}
setInterval(tick, 1000); tick();

/* ---------- boot ---------- */
(async () => {
  setStatus("BOOT · reading windows…");
  try {
    const st = await chrome.storage.local.get(["scope"]);
    S.scope = st.scope === "all" ? "all" : "this";
    S.winId = (await chrome.windows.getCurrent()).id;
    await load();
    await FX.out(220);                                  // boot reveal: static wiped away
    $("q").focus();
    console.log("[IRIS] ready, window", S.winId, "windows", S.wins.length);
  } catch (e) { FX.out(100); fail(e); }
})();
