// The script inside every exported page. It reads the page's data block and runs the map.
import type { ViewerData, ViewerMotion, ViewerScenario, ViewerStep } from "../render/compile";

type El = HTMLElement;

(() => {
  const dataEl = document.getElementById("wb-data");
  if (!dataEl) return;
  const D = JSON.parse(dataEl.textContent || "{}") as ViewerData;
  const NS = "http://www.w3.org/2000/svg";
  const $ = <T extends Element = El>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
  const $$ = <T extends Element = El>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
  const map = $<SVGSVGElement>("#map"), fx = $<SVGGElement>("#fx"), mapbox = $("#mapbox"), mapscroll = $("#mapscroll");
  const tip = $("#tip");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const narrow = matchMedia("(max-width: 1179px)");
  const hasFlows = D.scenarios.length > 0;
  let S: ViewerScenario & { played?: boolean } = D.scenarios[0];
  let idx = 0, runId = 0, playing = false, quiet = false;
  let pinned: Element | null = null, keyPinned: Element | null = null, anchor: Element | null = null;
  let curState: NonNullable<ViewerStep["state"]> = {}, view = "part";
  const basicOf = (k: string) => { const p = D.parts[k]; return (p && p.basic && D.basics[p.basic]) || null; };

  const mk = (tag: string, attrs: Record<string, string | number> = {}) => {
    const el = document.createElementNS(NS, tag);
    for (const k in attrs) el.setAttribute(k, String(attrs[k]));
    return el;
  };

  // Hidden copies of every motion path, used only to measure points along them
  const geo: Record<string, SVGPathElement> = {};
  for (const [k, d] of Object.entries(D.paths)) {
    geo[k] = mk("path", { d, class: "geo" }) as SVGPathElement;
    fx.appendChild(geo[k]);
  }
  const packet = mk("circle", { r: 10, class: "packet", cx: -50, cy: -50 }) as SVGCircleElement;
  fx.appendChild(packet);
  const xmarks: Record<string, SVGPathElement> = {};
  for (const [id, [x, y]] of Object.entries(D.xmarks)) {
    xmarks[id] = mk("path", { class: "xmark", d: `M${x - 16} ${y - 16} L${x + 16} ${y + 16} M${x + 16} ${y - 16} L${x - 16} ${y + 16}` }) as SVGPathElement;
  }

  const paceEl = $<HTMLSelectElement>("#pace");
  const pace = () => paceEl?.value || "read";
  const speed = () => (pace() === "quick" ? 1150 : 560);
  const words = (st: ViewerStep) => (st.text.replace(/<[^>]+>/g, "").match(/\S+/g) || []).length;
  const dwell = (st: ViewerStep) => (pace() === "quick" ? 700 : Math.min(12000, 2200 + words(st) * 60));
  const sleep = (ms: number, id: number) => new Promise<boolean>(r => setTimeout(() => r(id === runId), ms));

  function travel(dot: SVGCircleElement, key: string | undefined, reverse: boolean, id: number, track = dot === packet): Promise<boolean> {
    const p = key ? geo[key] : undefined;
    if (!p) return Promise.resolve(true);
    const L = p.getTotalLength();
    const dur = reduce.matches ? 0 : Math.max(260, (L / speed()) * 1000);
    return new Promise(res => {
      const t0 = performance.now();
      const frame = (now: number) => {
        if (id !== runId) return res(false);
        const t = dur ? Math.min(1, (now - t0) / dur) : 1;
        const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        const pt = p.getPointAtLength((reverse ? 1 - e : e) * L);
        dot.setAttribute("cx", String(pt.x));
        dot.setAttribute("cy", String(pt.y));
        if (track) keepInView(pt.x, pt.y);
        if (t < 1) requestAnimationFrame(frame); else res(true);
      };
      requestAnimationFrame(frame);
    });
  }

  async function pulse(key: string | undefined, id: number) {
    const dot = mk("circle", { r: 7, class: "pulse" }) as SVGCircleElement;
    fx.appendChild(dot);
    const ok = (await travel(dot, key, false, id, true)) && (await travel(dot, key, true, id, true));
    dot.remove();
    return ok;
  }

  async function burst(m: ViewerMotion, id: number) {
    const n = reduce.matches ? 1 : m.count || 5;
    const runs: Promise<boolean>[] = [];
    for (let i = 0; i < n; i++) {
      runs.push((async () => {
        if (!(await sleep(i * 170, id))) return false;
        // A red burst, such as a flood of refused requests, is red on the way in too
        const dot = mk("circle", { r: 7, class: m.bad ? "pulse packet bad" : "pulse" }) as SVGCircleElement;
        fx.appendChild(dot);
        // The first dot of a burst steers the view, so the dots don't fight over it
        let ok = await travel(dot, m.path, false, id, i === 0);
        if (ok && m.back) {
          dot.classList.add("packet", "bad");
          ok = await travel(dot, m.back, false, id, i === 0);
        }
        dot.remove();
        return ok;
      })());
    }
    return (await Promise.all(runs)).every(Boolean);
  }

  async function motions(st: ViewerStep, id: number) {
    for (const m of st.motion || []) {
      if (id !== runId) return false;
      if (m.type === "move") {
        packet.classList.toggle("bad", !!m.bad);
        if (!(await travel(packet, m.path, !!m.reverse, id))) return false;
      } else if (m.type === "pulse") {
        if (!(await pulse(m.path, id))) return false;
      } else if (m.type === "burst") {
        if (!(await burst(m, id))) return false;
      } else if (m.type === "pause") {
        if (!(await sleep(reduce.matches ? 0 : m.ms || 500, id))) return false;
      }
    }
    return true;
  }

  function placePacket(st: ViewerStep) {
    const first = (st.motion || []).find(m => m.type === "move" && m.path);
    if (first && geo[first.path!]) {
      const p = geo[first.path!], L = p.getTotalLength();
      const pt = p.getPointAtLength(first.reverse ? L : 0);
      packet.setAttribute("cx", String(pt.x));
      packet.setAttribute("cy", String(pt.y));
    } else if (st.at) {
      packet.setAttribute("cx", String(st.at[0]));
      packet.setAttribute("cy", String(st.at[1]));
    }
    packet.classList.toggle("bad", !!st.bad);
    packet.style.display = st.hidePacket ? "none" : "";
  }

  // Labels and states some steps change, such as a failed database
  const labelCache: Record<string, string> = {};
  function setLabel(id: string, text: string | null) {
    const el = document.getElementById(id);
    if (!el) return;
    if (!(id in labelCache)) labelCache[id] = el.textContent || "";
    el.textContent = text ?? labelCache[id];
  }
  function applyState(state: ViewerStep["state"] = {}) {
    for (const id in labelCache) setLabel(id, null);
    for (const [id, text] of Object.entries(state.labels || {})) setLabel(id, text);
    $$(".comp.down", map).forEach(el => el.classList.remove("down"));
    Object.values(xmarks).forEach(x => x.remove());
    for (const k of state.down || []) {
      document.getElementById("c-" + k)?.classList.add("down");
      if (xmarks[k]) fx.insertBefore(xmarks[k], packet);
    }
    map.classList.toggle("show-extra", !!state.extra);
    if (Object.keys(labelCache).length) placeQs();
  }

  // A step that lights nothing up leaves the whole map as it is
  function fadeRest() {
    const st = S?.steps[idx];
    const lit = !!st && ((st.on || []).length > 0 || (st.edges || []).length > 0);
    map.classList.toggle("focus", lit && !!$<HTMLInputElement>("#dim")?.checked);
  }

  function swapMarkers(el: Element, on: boolean) {
    for (const a of ["marker-end", "marker-start"]) {
      if (el.getAttribute(a)) el.setAttribute(a, on ? "url(#ah-on)" : "url(#ah)");
    }
  }

  function render(i: number) {
    idx = i;
    const st = S.steps[i];
    $$(".comp.on", map).forEach(el => el.classList.remove("on"));
    $$(".edge.on", map).forEach(el => { el.classList.remove("on"); swapMarkers(el, false); });
    $$(".note.on", map).forEach(el => el.classList.remove("on"));
    (st.on || []).forEach(k => document.getElementById("c-" + k)?.classList.add("on"));
    const edgesG = $("#edges", map);
    (st.edges || []).forEach(k => {
      const e = document.getElementById("e-" + k);
      // Lit lines go on top, so a shared stretch shows the step's colour
      if (e) { e.classList.add("on"); swapMarkers(e, true); edgesG.appendChild(e); }
      $$(`.note[data-e="${k}"]`, map).forEach(n => n.classList.add("on"));
    });
    fadeRest();
    curState = st.state || {};
    applyState(st.state);
    placePacket(st);

    $("#step-count").textContent = `Step ${i + 1} of ${S.steps.length}`;
    $("#step-title").textContent = st.title;
    $("#step-text").innerHTML = st.text;
    const ref = $("#step-ref");
    ref.hidden = !st.ref;
    if (st.ref) ref.innerHTML = st.ref[0] ? `<strong></strong> ${st.ref[1]}` : st.ref[1];
    if (st.ref && st.ref[0]) (ref.firstElementChild as El).textContent = st.ref[0] + ":";
    const w = st.details;
    $("#wire").hidden = !w;
    $("#wire-dl").innerHTML = (w?.rows || []).map(r => `<dt>${esc(r[0])}</dt><dd>${r[1]}</dd>`).join("");
    const msg = $("#wire-msg");
    msg.hidden = !w?.msg;
    msg.textContent = w?.msg || "";
    $$("#step-list button").forEach((b, j) => (j === i ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current")));
    ($("#btn-prev") as HTMLButtonElement).disabled = i === 0;
    ($("#btn-next") as HTMLButtonElement).disabled = i === S.steps.length - 1;
    follow(st);
    try { history.replaceState(null, "", `#${S.id}-${i + 1}`); } catch { /* not allowed in some frames */ }
  }

  // Safe for text and for attribute values
  function esc(s: string) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  const webLink = (u: string | undefined) => (u && /^https?:\/\/[^\s"'<>`]+$/i.test(u) ? u : "");

  // When the map is zoomed or wider than the screen, keep the step and the dot in view
  const scrolls = () => [mapscroll.scrollWidth > mapscroll.clientWidth + 4, mapscroll.scrollHeight > mapscroll.clientHeight + 4];
  function centerOn(x: number, y: number) {
    const [sw, sh] = scrolls();
    const m = map.getScreenCTM();
    if ((!sw && !sh) || !m) return;
    const sx = m.a * x + m.c * y + m.e, sy = m.b * x + m.d * y + m.f, b = mapscroll.getBoundingClientRect();
    if (sw) mapscroll.scrollLeft += sx - (b.left + b.width / 2);
    if (sh) mapscroll.scrollTop += sy - (b.top + b.height / 2);
  }
  // Centre the view on where this step starts: the dot, or the first moving dot when it's hidden
  function follow(st: ViewerStep) {
    if (!st.hidePacket) return centerOn(+packet.getAttribute("cx")!, +packet.getAttribute("cy")!);
    const first = (st.motion || []).find(m => m.path && geo[m.path]);
    if (!first) return;
    const p = geo[first.path!], pt = p.getPointAtLength(first.reverse ? p.getTotalLength() : 0);
    centerOn(pt.x, pt.y);
  }
  function keepInView(x: number, y: number) {
    const [sw, sh] = scrolls();
    const m = map.getScreenCTM();
    if ((!sw && !sh) || !m) return;
    const sx = m.a * x + m.c * y + m.e, sy = m.b * x + m.d * y + m.f;
    const b = mapscroll.getBoundingClientRect(), pad = Math.min(110, b.width / 4);
    if (sw) {
      if (sx < b.left + pad) mapscroll.scrollLeft -= b.left + pad - sx;
      else if (sx > b.right - pad) mapscroll.scrollLeft += sx - (b.right - pad);
    }
    if (sh) {
      if (sy < b.top + pad) mapscroll.scrollTop -= b.top + pad - sy;
      else if (sy > b.bottom - pad) mapscroll.scrollTop += sy - (b.bottom - pad);
    }
  }

  function setSend() {
    const b = $("#btn-send");
    if (playing) b.textContent = "Pause";
    else if (idx > 0 && idx < S.steps.length - 1) b.textContent = "Play from here";
    else if (idx === S.steps.length - 1 && S.played) b.textContent = S.again || D.page.againLabel || "Send again";
    else b.textContent = S.verb || D.page.sendLabel || "Send request";
  }

  // Stops whatever is running and clears any dots still in flight
  function cancelRun() {
    runId++;
    playing = false;
    $$(".pulse", fx).forEach(dot => dot.remove());
    return runId;
  }

  async function play(from: number) {
    const id = cancelRun();
    playing = true;
    setSend();
    for (let i = from; i < S.steps.length; i++) {
      render(i);
      setSend();
      if (!(await motions(S.steps[i], id))) return;
      if (i < S.steps.length - 1 && !(await sleep(dwell(S.steps[i]), id))) return;
    }
    S.played = true;
    playing = false;
    setSend();
  }

  async function stepTo(i: number) {
    const scenario = S, id = cancelRun();
    render(i);
    setSend();
    const ok = await motions(scenario.steps[i], id);
    if (ok && id === runId && S === scenario && i === scenario.steps.length - 1) { scenario.played = true; setSend(); }
  }

  function selectScenario(id: string, step = 0, animate = false) {
    S = D.scenarios.find(s => s.id === id) || D.scenarios[0];
    S.played = false;
    cancelRun();
    hideTip(true);
    $$<HTMLButtonElement>("#scenarios .scn").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.s === S.id)));
    $("#scn-title").textContent = S.name;
    $("#scn-sum").textContent = S.summary;
    $("#step-list").innerHTML = S.steps.map((st, j) => `<li><button type="button" data-i="${j}">${esc(st.title)}</button></li>`).join("");
    const i = Math.max(0, Math.min(step, S.steps.length - 1));
    if (animate) stepTo(i); else { render(i); setSend(); }
  }

  if (hasFlows) {
    $("#scenarios").innerHTML = D.scenarios.map(s => `<button type="button" class="scn" data-s="${s.id}" aria-pressed="false">${esc(s.name)}</button>`).join("");
    $("#scenarios").addEventListener("click", e => {
      const b = (e.target as Element).closest<HTMLElement>(".scn");
      if (b) selectScenario(b.dataset.s!);
    });
    $("#step-list").addEventListener("click", e => {
      const b = (e.target as Element).closest<HTMLElement>("button");
      if (b) stepTo(+b.dataset.i!);
    });
    $("#btn-send").addEventListener("click", () => {
      if (playing) { cancelRun(); setSend(); return; }
      play(idx === S.steps.length - 1 ? 0 : idx);
    });
    // Pause when the tab is hidden, since the animation can't run there
    document.addEventListener("visibilitychange", () => { if (document.hidden && playing) { cancelRun(); setSend(); } });
    $("#btn-next").addEventListener("click", () => { if (idx < S.steps.length - 1) stepTo(idx + 1); });
    $("#btn-prev").addEventListener("click", () => { if (idx > 0) stepTo(idx - 1); });
    $("#dim").addEventListener("change", fadeRest);
  }
  $(".zoom").addEventListener("click", e => {
    const b = (e.target as Element).closest<HTMLElement>("[data-z]");
    if (!b) return;
    const z = +b.dataset.z!;
    $$(".zoom [data-z]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    mapbox.style.setProperty("--z", String(z));
    mapscroll.classList.toggle("zoomed", z > 1);
    hideTip(true);
    if (hasFlows) requestAnimationFrame(() => follow(S.steps[idx]));
  });
  document.addEventListener("keydown", e => {
    const t = e.target instanceof Element ? e.target : document.body;
    if (t.closest("input, select, textarea")) return;
    if (e.key === "Escape") hideTip(true);
    if (!hasFlows) return;
    if (e.key === "ArrowRight" && !t.closest(".comp, .area-label")) { e.preventDefault(); $("#btn-next").click(); }
    if (e.key === "ArrowLeft" && !t.closest(".comp, .area-label")) { e.preventDefault(); $("#btn-prev").click(); }
  });

  // Which flows each part appears in, for the hover card
  const appears: Record<string, { s: string; i: number; name: string }[]> = {};
  for (const s of D.scenarios) s.steps.forEach((st, j) => (st.on || []).forEach(cid => {
    const k = document.getElementById("c-" + cid)?.getAttribute("data-k");
    if (!k) return;
    appears[k] = appears[k] || [];
    if (!appears[k].some(a => a.s === s.id)) appears[k].push({ s: s.id, i: j, name: s.name });
  }));

  // The card closes a moment after the pointer leaves, so it can be reached
  let closeTimer = 0;
  const cancelClose = () => clearTimeout(closeTimer);
  const closeSoon = () => {
    cancelClose();
    closeTimer = window.setTimeout(() => { if (!tip.matches(":hover") && !tip.contains(document.activeElement)) hideTip(false); }, 250);
  };

  // The card has two views: what the part does here, and the basics of what it is
  function showTip(el: Element, pin: boolean, fromKey = false, want = "part") {
    // A step can swap a part's card, such as a phone turning into a bot
    const k = (curState.cards || {})[el.id] || el.getAttribute("data-k") || "", p = D.parts[k];
    if (!p) return;
    const b = basicOf(k), basics = want === "basics" && !!b;
    view = basics ? "basics" : "part";
    cancelClose();
    $("#tip-kind").textContent = basics ? "The basics" : p.kind;
    $("#tip-kind").hidden = !basics && !p.kind;
    $("#tip-name").textContent = basics ? b!.q : p.name;
    $("#tip-what").innerHTML = basics ? b!.a : p.what;
    $("#tip-what").hidden = !basics && !p.what;
    $("#tip-here").innerHTML = basics ? "" : p.here || "";
    $("#tip-here").hidden = basics || !p.here;
    $("#tip-local").innerHTML = basics ? "" : p.note || "";
    $("#tip-local").hidden = basics || !p.note;
    const list = basics ? [] : appears[k] || [];
    $("#tip-in").innerHTML = list.length ? "In: " + list.map(a => `<button type="button" data-s="${a.s}" data-i="${a.i}">${esc(a.name)}</button>`).join("") : "";
    $("#tip-in").hidden = !list.length;
    $("#tip-q").hidden = basics || !b;
    if (b) $("#tip-q").setAttribute("aria-label", b.q);
    $("#tip-foot").hidden = !basics;
    if (basics) {
      const more = $<HTMLAnchorElement>("#tip-more");
      const href = webLink(b!.more);
      more.hidden = !href;
      if (href) more.href = href;
      more.textContent = b!.src || D.page.docsLabel || "More in the AWS docs";
    }
    $$(".q.on", map).forEach(m => m.classList.remove("on"));
    if (basics) el.querySelector(".q")?.classList.add("on");
    $("#tip-x").hidden = !pin;
    tip.hidden = false;
    pinned = pin ? el : null;
    tip.setAttribute("role", pin ? "dialog" : "tooltip");
    if (anchor && anchor !== el) anchor.removeAttribute("aria-describedby");
    anchor = el;
    if (pin) el.removeAttribute("aria-describedby"); else el.setAttribute("aria-describedby", "tip");
    // On narrow screens the card is a sheet at the bottom of the screen
    tip.classList.toggle("sheet", narrow.matches);
    if (narrow.matches) {
      tip.style.left = tip.style.top = "";
    } else {
      // Beside the part when there's room, otherwise under it, inside the visible part of the map
      const r = el.getBoundingClientRect(), bx = mapbox.getBoundingClientRect(), s = mapscroll.getBoundingClientRect();
      const L = Math.max(s.left, 0) + 6, R = Math.min(s.right, innerWidth) - 6;
      const T = Math.max(s.top, 0) + 6, Bt = Math.min(s.bottom, innerHeight) - 6;
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      let x: number, beside = true;
      if (r.right + 10 + tw <= R) x = r.right + 10;
      else if (r.left - 10 - tw >= L) x = r.left - 10 - tw;
      else { beside = false; x = Math.min(Math.max(L, r.left + r.width / 2 - tw / 2), R - tw); }
      const y = Math.max(T, Math.min(beside ? r.top : r.bottom + 8, Bt - th));
      tip.style.left = x - bx.left + "px";
      tip.style.top = y - bx.top + "px";
    }
    // A card pinned from the keyboard takes focus, so its buttons can be reached
    keyPinned = pin && fromKey ? el : null;
    if (keyPinned) $("#tip-x").focus({ preventScroll: true });
  }
  function hideTip(force: boolean) {
    if (pinned && !force) return;
    const back = tip.contains(document.activeElement) ? keyPinned || pinned : null;
    anchor?.removeAttribute("aria-describedby");
    anchor = null;
    pinned = null;
    keyPinned = null;
    tip.hidden = true;
    $$(".q.on", map).forEach(m => m.classList.remove("on"));
    // Hand focus back without the focus handler opening the card again
    if (back) { quiet = true; (back as SVGElement).focus({ preventScroll: true }); quiet = false; }
  }
  const target = (e: Event) => (e.target as Element).closest?.(".comp[data-k], .area-label[role]") || null;
  const onQ = (e: Event) => !!(e.target as Element).closest?.(".q");
  map.addEventListener("pointerover", e => {
    const el = target(e);
    if (!el || pinned) return;
    if (onQ(e)) return showTip(el, false, false, "basics");
    // Moving around inside a part keeps whichever view is open
    if (anchor === el && !tip.hidden) return cancelClose();
    showTip(el, false);
  });
  map.addEventListener("pointerout", e => {
    const el = target(e);
    const to = (e as PointerEvent).relatedTarget as Node | null;
    if (el && !el.contains(to) && !tip.contains(to)) closeSoon();
  });
  tip.addEventListener("pointerenter", cancelClose);
  tip.addEventListener("pointerleave", closeSoon);
  map.addEventListener("click", e => {
    const el = target(e);
    if (!el) { hideTip(true); return; }
    const want = onQ(e) ? "basics" : "part";
    if (pinned === el && view === want) hideTip(true); else showTip(el, true, false, want);
  });
  map.addEventListener("focusin", e => { const el = target(e); if (el && !pinned && !quiet) showTip(el, false); });
  map.addEventListener("focusout", e => { if (!tip.contains((e as FocusEvent).relatedTarget as Node)) closeSoon(); });
  map.addEventListener("keydown", e => {
    const el = target(e);
    if (el && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); if (pinned === el) hideTip(true); else showTip(el, true, true); }
  });
  $("#tip-x").addEventListener("click", () => hideTip(true));
  // Switching views pins the card and moves focus to its new title
  function switchView(want: string) {
    if (!anchor) return;
    showTip(anchor, true, false, want);
    $("#tip-name").focus({ preventScroll: true });
  }
  $("#tip-q").addEventListener("click", () => switchView("basics"));
  $("#tip-back").addEventListener("click", () => switchView("part"));
  $("#tip-in").addEventListener("click", e => {
    const b = (e.target as Element).closest<HTMLElement>("button");
    if (!b) return;
    hideTip(true);
    selectScenario(b.dataset.s!, +b.dataset.i!, true);
  });

  // Compared as text, since a key put into a selector could break it
  const partOnMap = (k: string) => $$<SVGGElement>("[data-k][role]", map).find(el => el.getAttribute("data-k") === k);

  // The parts list under the map
  const partsEl = $("#parts");
  if (partsEl) {
    partsEl.innerHTML = D.groups.map(g => `<div class="part-group"><h3>${esc(g.name)}</h3><dl>${g.keys.map(k => {
      const p = D.parts[k], bs = basicOf(k);
      const where = partOnMap(k);
      const name = where ? `<button type="button" data-find="${esc(k)}">${esc(p.name)}</button>` : esc(p.name);
      const qb = bs ? `<button type="button" class="qbtn" data-bx="${esc(k)}" aria-expanded="false" aria-controls="bx-${esc(k)}" aria-label="${esc(bs.q)}">?</button>` : "";
      const href = webLink(bs?.more);
      const more = href ? ` <a href="${esc(href)}" target="_blank" rel="noopener">${esc(bs!.src || D.page.docsLabel || "More in the AWS docs")}</a>` : "";
      const bx = bs ? `<p class="bx" id="bx-${esc(k)}" hidden><strong>${esc(bs.q)}</strong> ${bs.a}${more}</p>` : "";
      const kind = p.kind ? `<span class="kind">${esc(p.kind)}</span>` : "";
      return `<div><dt>${name}${qb}${kind}</dt><dd>${bx}${p.what} ${p.here || ""} ${p.note ? `<span class="local">${p.note}</span>` : ""}</dd></div>`;
    }).join("")}</dl></div>`).join("");
    partsEl.addEventListener("click", e => {
      const qb = (e.target as Element).closest<HTMLElement>("[data-bx]");
      if (qb) {
        const box = document.getElementById("bx-" + qb.dataset.bx)!, open = box.hidden;
        box.hidden = !open;
        qb.setAttribute("aria-expanded", String(open));
        return;
      }
      const b = (e.target as Element).closest<HTMLElement>("[data-find]");
      if (!b) return;
      const el = partOnMap(b.dataset.find || "");
      if (!el) return;
      el.scrollIntoView({ block: "center", inline: "center" });
      quiet = true;
      el.focus({ preventScroll: true });
      quiet = false;
      showTip(el, true);
    });
  }

  // Put each ? just after its name, once the font's real widths are known
  function placeQs() {
    for (const q of $$<SVGGElement>(".q", map)) {
      const t = q.previousElementSibling as SVGTextElement | null;
      if (!t || t.tagName !== "text") continue;
      const a = t.getAttribute("text-anchor") || "start";
      if (a === "end") continue; // right-aligned names were moved over in the export
      const x = +t.getAttribute("x")!, w = t.getComputedTextLength();
      const qx = (a === "middle" ? x + w / 2 : x + w) + 13, qy = +t.getAttribute("y")! - +t.getAttribute("font-size")! * 0.35;
      q.setAttribute("transform", `translate(${qx.toFixed(1)} ${qy.toFixed(1)})`);
      // Stretch the part's hover area over its ?
      const hit = (q.parentNode as Element).querySelector<SVGRectElement>(":scope > .hit");
      if (!hit || hit.classList.contains("lb")) continue;
      if (!hit.dataset.w) hit.dataset.w = hit.getAttribute("width")!;
      const x1 = +hit.getAttribute("x")!;
      hit.setAttribute("width", String(Math.max(+hit.dataset.w, qx + 13 - x1)));
    }
  }
  placeQs();
  if (document.fonts) document.fonts.ready.then(placeQs);

  // Under 1180px the summary, controls and step text sit above the map
  const lead = $("#lead"), panel = $(".panel");
  if (hasFlows && panel) {
    const leadParts = [panel.firstElementChild!, $(".controls"), $(".stepbox")];
    const arrange = () => {
      if (narrow.matches) leadParts.forEach(p => lead.appendChild(p));
      else [...leadParts].reverse().forEach(p => panel.prepend(p));
      hideTip(true);
    };
    narrow.addEventListener("change", arrange);
    arrange();

    // Open the flow and step named in the address, such as #home or #home-3
    const m = (location.hash || "").match(/^#([a-z0-9]+)(?:-(\d+))?$/);
    if (m && D.scenarios.some(s => s.id === m[1])) selectScenario(m[1], m[2] ? +m[2] - 1 : 0);
    else selectScenario(D.scenarios[0].id);
  }
})();
