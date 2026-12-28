// Cold chain replay: the page. Reads the controls, plays the shipment, draws the timeline.
(function () {
  "use strict";
  var C = window.ColdChain;
  var STEP = C.STEP_MIN;
  var $ = function (id) { return document.getElementById(id); };
  var NS = "http://www.w3.org/2000/svg";

  var state = {
    id: C.SHIPMENTS[0].id,
    cursor: 0,
    playing: false,
    acks: {},
    pausedFor: {},
    res: null
  };

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function shipment() { return C.getShipment(state.id); }
  function lastT() { var d = shipment().data; return d[d.length - 1].t; }
  function atEnd() { return state.cursor >= lastT(); }

  function settings() {
    return { low: $("low").value, high: $("high").value, delayMin: $("delay").value, noDataMin: $("nodata").value };
  }

  // ---------- picker ----------
  function buildPicker() {
    var box = $("picker");
    C.SHIPMENTS.forEach(function (s) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "pick";
      b.dataset.id = s.id;
      b.innerHTML = "<strong>" + esc(s.name) + "</strong><span>" + esc(s.summary) + "</span>";
      b.addEventListener("click", function () { choose(s.id); });
      box.appendChild(b);
    });
  }

  function choose(id) {
    stop();
    state.id = id;
    state.cursor = 0;
    state.acks = {};
    state.pausedFor = {};
    Array.prototype.forEach.call(document.querySelectorAll(".pick"), function (b) {
      b.setAttribute("aria-pressed", b.dataset.id === id ? "true" : "false");
    });
    var s = shipment();
    $("laneName").textContent = s.shipment + " · " + s.lane;
    $("tryThis").textContent = "Try this: " + s.tryThis;
    recompute();
  }

  // ---------- evaluation ----------
  function recompute() {
    var s = shipment();
    state.res = C.evaluate(s, settings(), state.acks);
    var cmp = $("compare");
    if (!state.res.ok) {
      cmp.innerHTML = '<span class="error">' + esc(state.res.error) + "</span>";
    } else {
      var c = C.compareToDefaults(s, settings());
      var same = c.now === c.defaults;
      cmp.innerHTML = "<strong>Same shipment, these rules:</strong> " + esc(c.now) + ". " +
        (same ? '<span class="muted">Same as the example settings.</span>'
              : '<span class="muted">With the example settings (2.0 to 8.0 °C, 30 min delay, 30 min no-data): ' + esc(c.defaults) + ".</span>");
    }
    render();
  }

  function onSettingsChange() {
    state.acks = {};
    state.pausedFor = {};
    recompute();
  }

  // ---------- drawing ----------
  var W = 900, L = 52, R = 14;
  var TOP = 14, TBOT = 206, DOOR_Y = 224, DOOR_H = 18, READ_Y = 262, READ_H = 14, AXIS_Y = 300;

  function el(name, attrs, text) {
    var e = document.createElementNS(NS, name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  }

  function draw() {
    var svg = $("chart");
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var s = shipment(), res = state.res, data = s.data;
    var end = data[data.length - 1].t + STEP;
    var set = res.ok ? res.settings : C.cleanSettings(C.DEFAULTS);
    var x = function (t) { return L + (t / end) * (W - L - R); };
    var temps = data.filter(function (r) { return r.temp !== null; }).map(function (r) { return r.temp; });
    var yMin = Math.floor(Math.min(set.low - 2, Math.min.apply(null, temps) - 1));
    var yMax = Math.ceil(Math.max(set.high + 2, Math.max.apply(null, temps) + 1));
    var y = function (v) { return TBOT - (v - yMin) / (yMax - yMin) * (TBOT - TOP); };
    var cur = state.cursor;

    var defs = el("defs", {});
    var pat = el("pattern", { id: "hatch", width: 6, height: 6, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" });
    pat.appendChild(el("rect", { width: 6, height: 6, fill: "#eef1f5" }));
    pat.appendChild(el("rect", { width: 3, height: 6, fill: "#c9d1db" }));
    defs.appendChild(pat);
    svg.appendChild(defs);

    // Lane labels and frames.
    svg.appendChild(el("text", { x: 4, y: TOP + 8, "font-size": 11, fill: "#5b6878" }, "°C"));
    svg.appendChild(el("text", { x: 4, y: DOOR_Y + 13, "font-size": 11, fill: "#5b6878" }, "Door"));
    svg.appendChild(el("text", { x: 4, y: READ_Y + 11, "font-size": 11, fill: "#5b6878" }, "Readings"));
    svg.appendChild(el("rect", { x: L, y: DOOR_Y, width: W - L - R, height: DOOR_H, fill: "#f6f8fa" }));
    svg.appendChild(el("rect", { x: L, y: READ_Y, width: W - L - R, height: READ_H, fill: "#f6f8fa" }));

    // Gridlines and the limit band.
    for (var v = yMin; v <= yMax; v += (yMax - yMin > 16 ? 4 : 2)) {
      svg.appendChild(el("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: "#eef1f5" }));
      svg.appendChild(el("text", { x: L - 6, y: y(v) + 4, "font-size": 10, fill: "#8a96a6", "text-anchor": "end" }, v));
    }
    svg.appendChild(el("rect", { x: L, y: y(set.high), width: W - L - R, height: y(set.low) - y(set.high), fill: "#e3f4e6" }));
    [set.high, set.low].forEach(function (lim) {
      svg.appendChild(el("line", { x1: L, x2: W - R, y1: y(lim), y2: y(lim), stroke: "#1e7a35", "stroke-dasharray": "5 4", "stroke-width": 1 }));
    });
    svg.appendChild(el("text", { x: W - R - 4, y: y(set.high) - 4, "font-size": 10, fill: "#1e7a35", "text-anchor": "end" }, "limit " + set.high.toFixed(1) + " °C"));
    svg.appendChild(el("text", { x: W - R - 4, y: y(set.low) + 12, "font-size": 10, fill: "#1e7a35", "text-anchor": "end" }, "limit " + set.low.toFixed(1) + " °C"));

    // Hour axis.
    for (var t = 0; t <= end; t += 60) {
      svg.appendChild(el("line", { x1: x(t), x2: x(t), y1: READ_Y + READ_H, y2: READ_Y + READ_H + 5, stroke: "#b9c4d2" }));
      svg.appendChild(el("text", { x: x(t), y: AXIS_Y, "font-size": 10, fill: "#5b6878", "text-anchor": "middle" }, C.clock(t)));
    }

    // Unknown stretches: hatched across all three lanes, only up to the cursor.
    var shownTo = Math.min(cur, end);
    var overlays = [];
    (res.ok ? res.gaps : []).forEach(function (g) {
      if (g.startT > shownTo) return;
      var gx0 = x(g.startT), gx1 = x(Math.min(g.endT, shownTo + STEP));
      svg.appendChild(el("rect", { x: gx0, y: TOP, width: gx1 - gx0, height: TBOT - TOP, fill: "url(#hatch)", opacity: 0.85 }));
      svg.appendChild(el("rect", { x: gx0, y: DOOR_Y, width: gx1 - gx0, height: DOOR_H, fill: "url(#hatch)" }));
      if (gx1 - gx0 > 90) {
        var cx = (gx0 + gx1) / 2;
        overlays.push(el("rect", { x: cx - 70, y: TBOT - 44, width: 140, height: 36, rx: 5, fill: "#ffffff", opacity: 0.95 }));
        overlays.push(el("text", { x: cx, y: TBOT - 29, "font-size": 12, "font-weight": 700, fill: "#23364f", "text-anchor": "middle" }, "No readings: unknown"));
        overlays.push(el("text", { x: cx, y: TBOT - 14, "font-size": 10.5, fill: "#5b6878", "text-anchor": "middle" }, "not the same as in range"));
      }
    });

    // Door lane and readings lane.
    var openFrom = null;
    data.forEach(function (r, i) {
      var shown = r.t <= cur;
      if (shown && r.door === 1 && openFrom === null) openFrom = r.t;
      var last = i === data.length - 1 || data[i + 1].t > cur;
      if (openFrom !== null && (!shown || r.door !== 1 || last)) {
        var to = shown && r.door === 1 ? r.t + STEP : r.t;
        svg.appendChild(el("rect", { x: x(openFrom), y: DOOR_Y + 2, width: x(to) - x(openFrom), height: DOOR_H - 4, fill: "#23364f" }));
        openFrom = null;
      }
    });
    data.forEach(function (r) {
      if (r.t > cur) return;
      var w = x(r.t + STEP) - x(r.t);
      if (r.temp === null) {
        svg.appendChild(el("line", { x1: x(r.t) + w / 2, x2: x(r.t) + w / 2, y1: READ_Y + 3, y2: READ_Y + READ_H - 3, stroke: "#b42318", "stroke-width": 1, opacity: 0.5 }));
      } else {
        svg.appendChild(el("line", { x1: x(r.t) + w / 2, x2: x(r.t) + w / 2, y1: READ_Y + 2, y2: READ_Y + READ_H - 2, stroke: "#5b6878", "stroke-width": 1.2 }));
      }
    });

    // Temperature line, broken at gaps, with out-of-range points in red.
    var path = "", pen = false;
    data.forEach(function (r) {
      if (r.t > cur || r.temp === null) { pen = false; return; }
      path += (pen ? "L" : "M") + x(r.t).toFixed(1) + " " + y(r.temp).toFixed(1);
      pen = true;
    });
    if (path) svg.appendChild(el("path", { d: path, fill: "none", stroke: "#23364f", "stroke-width": 2, "stroke-linejoin": "round" }));
    data.forEach(function (r) {
      if (r.t > cur || r.temp === null) return;
      if (r.temp > set.high || r.temp < set.low) svg.appendChild(el("circle", { cx: x(r.t), cy: y(r.temp), r: 2.8, fill: "#b42318" }));
    });

    // Alerts and acknowledgments that have happened by now.
    var labelsAt = [];
    (res.ok ? res.alerts : []).forEach(function (a) {
      if (a.t > cur) return;
      var ax = x(a.t);
      svg.appendChild(el("line", { x1: ax, x2: ax, y1: TOP, y2: READ_Y + READ_H, stroke: "#b42318", "stroke-width": 2 }));
      var ly = TOP + 52 + (labelsAt.filter(function (p) { return Math.abs(p - ax) < 120; }).length * 28);
      labelsAt.push(ax);
      var right = ax < W - 170;
      var tag = el("text", { x: right ? ax + 5 : ax - 5, y: ly, "font-size": 11, "font-weight": 700, fill: "#b42318", "text-anchor": right ? "start" : "end" },
        (a.kind === "no-data" ? "No-data alert " : "Alert ") + C.clock(a.t));
      svg.appendChild(tag);
      if (a.ack && a.ack.t <= cur) {
        var kx = x(a.ack.t);
        svg.appendChild(el("line", { x1: kx, x2: kx, y1: TOP, y2: READ_Y + READ_H, stroke: "#23364f", "stroke-width": 2, "stroke-dasharray": "3 2" }));
        svg.appendChild(el("text", { x: right ? kx + 5 : kx - 5, y: ly + 13, "font-size": 10.5, fill: "#23364f", "text-anchor": right ? "start" : "end" }, "Ack " + C.clock(a.ack.t)));
      }
    });

    overlays.forEach(function (o) { svg.appendChild(o); });

    // Not yet played: a soft veil.
    if (cur < end - STEP) {
      svg.appendChild(el("rect", { x: x(cur), y: TOP, width: W - R - x(cur), height: READ_Y + READ_H - TOP, fill: "#ffffff", opacity: 0.55 }));
    }
    // Cursor.
    svg.appendChild(el("line", { x1: x(cur), x2: x(cur), y1: TOP - 6, y2: READ_Y + READ_H + 4, stroke: "#0e1b2d", "stroke-width": 1.5 }));
    svg.appendChild(el("circle", { cx: x(cur), cy: TOP - 6, r: 4, fill: "#ffc400", stroke: "#0e1b2d" }));
    svg.appendChild(el("text", { x: W - R, y: AXIS_Y + 26, "font-size": 10, fill: "#8a96a6", "text-anchor": "end" }, "Simulated data. Fictional shipment."));

    draw.x = x; draw.end = end;
  }

  // ---------- the rest of the page ----------
  function readingAt(t) {
    var d = shipment().data;
    var i = Math.min(d.length - 1, Math.max(0, Math.floor(t / STEP)));
    var lastSeen = null;
    for (var k = i; k >= 0; k--) if (d[k].temp !== null) { lastSeen = d[k]; break; }
    return { r: d[i], lastSeen: lastSeen };
  }

  function updateNow() {
    var res = state.res, set = res.ok ? res.settings : C.cleanSettings(C.DEFAULTS);
    var now = readingAt(state.cursor), r = now.r;
    $("nowTime").textContent = C.clock(r.t);
    if (r.temp === null) {
      $("nowTemp").textContent = "None";
      var since = now.lastSeen ? r.t - now.lastSeen.t : r.t + STEP;
      $("nowStatus").innerHTML = '<span class="pill s-unknown">Unknown</span> <span class="small muted">no reading for ' + esc(C.span(since)) + "</span>";
      $("nowDoor").textContent = "Unknown";
    } else {
      $("nowTemp").textContent = r.temp.toFixed(1) + " °C (" + C.toF(r.temp).toFixed(1) + " °F)";
      var st = C.statusOf(r, set);
      $("nowStatus").innerHTML = st === "in" ? '<span class="pill s-in">In range</span>'
        : '<span class="pill s-out">' + (st === "high" ? "Above limit" : "Below limit") + "</span>";
      $("nowDoor").textContent = r.door === 1 ? "Open" : "Closed";
    }
  }

  function updateLog() {
    var ul = $("log");
    ul.innerHTML = "";
    if (!state.res.ok) return;
    var shown = state.res.events.filter(function (e) { return e.t <= state.cursor; });
    if (!shown.length) {
      ul.innerHTML = '<li><time>' + C.clock(0) + '</time><span class="muted">Shipment leaves Warehouse North. Press Play.</span></li>';
      return;
    }
    shown.forEach(function (e) {
      var li = document.createElement("li");
      li.innerHTML = "<time>" + C.clock(e.t) + '</time><span class="' + esc(e.kind) + '">' + esc(e.text) + "</span>";
      ul.appendChild(li);
    });
    ul.scrollTop = ul.scrollHeight;
  }

  function pendingAlert() {
    if (!state.res.ok) return null;
    var cur = state.cursor;
    for (var i = 0; i < state.res.alerts.length; i++) {
      var a = state.res.alerts[i];
      if (a.t <= cur && (!a.ack || a.ack.t > cur)) return a;
    }
    return null;
  }

  function updateAlertBar() {
    var a = pendingAlert(), bar = $("alertbar");
    if (!a) { bar.classList.remove("show"); return; }
    bar.classList.add("show");
    bar.dataset.alertId = a.id;
    $("alertText").textContent = a.kind === "no-data"
      ? "No-data alert at " + C.clock(a.t) + ": nothing from the logger since " + (a.lastSeenT === null ? "the start" : C.clock(a.lastSeenT)) + "."
      : "Out-of-range alert at " + C.clock(a.t) + ": " + (a.direction === "high" ? "above" : "below") + " the limit since " + C.clock(a.runStartT) + ".";
    $("ackHint").textContent = a.ack
      ? "If nobody acknowledges, " + a.ack.by + " does at " + C.clock(a.ack.t) + "."
      : "Not acknowledged yet.";
  }

  function updateSummary() {
    var box = $("summary"), res = state.res;
    if (!res.ok) { box.innerHTML = '<p class="error">' + esc(res.error) + "</p>"; return; }
    if (!atEnd()) {
      box.innerHTML = '<div class="wait">Play to the end, or press Skip to end, to see the answer.</div>';
      return;
    }
    var tempAlert = res.alerts.filter(function (a) { return a.kind === "temperature"; })[0];
    var first = res.alerts[0];
    box.innerHTML =
      '<div class="verdict v-' + esc(res.verdict.key) + '"><h3>' + esc(res.verdict.title) + "</h3><p>" + esc(res.verdict.text) + "</p></div>" +
      '<dl class="stats">' +
      "<div><dt>Readings out of range</dt><dd>" + esc(C.span(res.minutes.out)) + "</dd></div>" +
      "<div><dt>No readings (unknown)</dt><dd>" + esc(C.span(res.minutes.unknown)) + "</dd></div>" +
      "<div><dt>First alert</dt><dd>" + (first ? esc((first.kind === "no-data" ? "No data, " : "Out of range, ") + C.clock(first.t)) : "None") + "</dd></div>" +
      "<div><dt>Acknowledged</dt><dd>" + (first ? (first.ack ? esc(C.clock(first.ack.t) + ", " + C.later(first.ackAfterMin, " later")) : "Not acknowledged") : "Nothing to acknowledge") + "</dd></div>" +
      "</dl>" +
      (first && first.ack ? '<p class="small muted" style="margin:10px 0 0">Acknowledged by ' + esc(first.ack.by) + ".</p>" : "") +
      (!tempAlert && res.quietExcursions.length ? '<p class="small muted" style="margin:10px 0 0">The reading was out of range for ' + esc(C.span(res.minutes.out)) + ", shorter than the alert delay, so no out-of-range alert fired.</p>" : "") +
      (res.gaps.length ? '<p class="small muted" style="margin:10px 0 0">Worst case, the air was out of range for up to ' + esc(C.span(res.worstCaseOutMin)) + ". The data can't rule that out.</p>" : "");
  }

  function currentOwnership(){return C.ownership(shipment(),state.res,$("decision-deadline").value,$("contact-response").value,state.cursor);}
  function updateOwnership() {
    var o=currentOwnership(), cb=$("contact-box"), ob=$("owner-box");
    $("contact-summary").textContent=o.active?o.attempts.map(function(a){return a.by+" · "+C.clock(a.t);}).join("; "):"Waiting for first alert.";
    $("owner-summary").textContent=o.active?(o.accepted?o.accepted.by+" · "+C.clock(o.accepted.t):"Unassigned — OPEN"):"Waiting for first alert.";
    ob.dataset.status=o.active?(o.accepted?"accepted":"open"):"waiting";
    $("ownership-deadline").textContent=o.active?"First alert: "+C.clock(o.alertT)+" · Original decision deadline: "+C.clock(o.deadline)+(o.overdue?" (MISSED)":""):"Clock starts at the first alert in this exercise.";
    var message=o.active?(o.accepted?(o.overdue?"Ownership accepted after the deadline; lateness remains on record.":"Ownership accepted; decision is still pending."):(o.overdue?"Deadline missed. Backup contacted; escalation remains open.":"Contact attempted; still waiting for a named owner.")):"No open alert yet.";
    if($("ownership-status").textContent!==message)$("ownership-status").textContent=message;
    $("ownership-events").textContent=o.active?"Backup: "+o.backup+" · "+(o.attempts.length>1?"called at "+C.clock(o.attempts[1].t):"not yet needed"):"";
    var e=shipment().localEvidence, ev=$("logger-evidence");
    ev.hidden=!e || state.cursor<e.t;
    ev.textContent=ev.hidden?"": "Recovered evidence: "+e.text;
  }
  function updateHandoff() {
    var wrap = $("handoffWrap"), res = state.res;
    if (!res.ok || !atEnd()) {
      wrap.innerHTML = '<div class="wait">The handoff note appears when the replay reaches the end of the shipment.</div>';
      return;
    }
    wrap.innerHTML = '<p class="small muted" style="margin:0 0 8px">Ready to paste into an email, ticket or shift log. You can edit it here first. It leaves the product decision to a person.</p>' +
      '<textarea id="handoff" aria-label="Handoff note" spellcheck="false"></textarea>' +
      '<div class="controls" style="margin:10px 0 0"><button type="button" class="primary" id="copy">Copy handoff</button><span id="copied" class="copied" aria-live="polite"></span></div>';
    $("handoff").value = C.handoff(shipment(), res)+"\n\nOwnership escalation (first alert):\n"+C.ownershipText(currentOwnership())+
      (shipment().localEvidence?"\n\nRecovered evidence: "+shipment().localEvidence.text:"");
    $("copy").addEventListener("click", copyHandoff);
  }

  function copyHandoff() {
    var ta = $("handoff");
    var done = function () { $("copied").textContent = "Copied"; setTimeout(function () { var c = $("copied"); if (c) c.textContent = ""; }, 2000); };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(ta.value).then(done, function () { ta.select(); document.execCommand("copy"); done(); });
    } else { ta.select(); document.execCommand("copy"); done(); }
  }

  var lastEndState = null;
  function render() {
    draw();
    updateNow();
    updateLog();
    updateAlertBar();
    updateOwnership();
    var endState = atEnd() + "|" + JSON.stringify(state.res.ok ? [state.res.settings, state.acks, $("decision-deadline").value, $("contact-response").value] : state.res.error) + state.id;
    if (endState !== lastEndState) { updateSummary(); updateHandoff(); lastEndState = endState; }
    $("play").textContent = state.playing ? "Pause" : (atEnd() ? "Replay" : (state.cursor > 0 ? "Resume" : "Play"));
  }

  // ---------- playback ----------
  var lastFrame = null;
  function tick(ts) {
    if (!state.playing) return;
    if (lastFrame === null) lastFrame = ts;
    var dt = Math.min(0.1, (ts - lastFrame) / 1000);
    lastFrame = ts;
    var prev = state.cursor;
    var next = Math.min(lastT(), prev + dt * parseFloat($("speed").value));
    if ($("pauseOnAlert").checked && state.res.ok) {
      for (var i = 0; i < state.res.alerts.length; i++) {
        var a = state.res.alerts[i];
        if (a.t > prev && a.t <= next && !state.pausedFor[a.id]) {
          state.pausedFor[a.id] = true;
          state.cursor = a.t;
          stop();
          render();
          var input = $("ackName");
          if (input) input.focus({ preventScroll: true });
          return;
        }
      }
    }
    state.cursor = next;
    if (atEnd()) { stop(); }
    render();
    if (state.playing) requestAnimationFrame(tick);
  }

  function play() {
    if (atEnd()) { state.cursor = 0; state.pausedFor = {}; }
    state.playing = true;
    lastFrame = null;
    render();
    requestAnimationFrame(tick);
  }
  function stop() { state.playing = false; lastFrame = null; }

  // ---------- wiring ----------
  function scrubTo(evt) {
    var svg = $("chart"), box = svg.getBoundingClientRect();
    var vx = (evt.clientX - box.left) / box.width * W;
    var t = (vx - L) / (W - L - R) * draw.end;
    t = Math.max(0, Math.min(lastT(), Math.round(t / STEP) * STEP));
    stop();
    state.cursor = t;
    render();
  }

  function init() {
    buildPicker();
    ["decision-deadline","contact-response"].forEach(function(id){$(id).addEventListener("change",render);});
    ["low", "high", "delay", "nodata"].forEach(function (id) {
      $(id).addEventListener("input", onSettingsChange);
      $(id).addEventListener("change", onSettingsChange);
    });
    $("resetSettings").addEventListener("click", function () {
      $("low").value = C.DEFAULTS.low; $("high").value = C.DEFAULTS.high;
      $("delay").value = String(C.DEFAULTS.delayMin); $("nodata").value = String(C.DEFAULTS.noDataMin);
      $("decision-deadline").value="30"; $("contact-response").value="backup";
      onSettingsChange();
    });
    $("play").addEventListener("click", function () { if (state.playing) { stop(); render(); } else play(); });
    $("restart").addEventListener("click", function () { stop(); state.cursor = 0; state.pausedFor = {}; state.acks = {}; recompute(); });
    $("skip").addEventListener("click", function () { stop(); state.cursor = lastT(); render(); });
    $("ackBtn").addEventListener("click", function () {
      var id = $("alertbar").dataset.alertId;
      if (!id) return;
      var name = $("ackName").value.trim() || "You (demo visitor)";
      state.acks[id] = { by: name, t: Math.round(state.cursor) };
      recompute();
    });
    var svg = $("chart"), dragging = false;
    svg.addEventListener("pointerdown", function (e) { dragging = true; svg.setPointerCapture(e.pointerId); scrubTo(e); });
    svg.addEventListener("pointermove", function (e) { if (dragging) scrubTo(e); });
    svg.addEventListener("pointerup", function () { dragging = false; });
    svg.addEventListener("pointercancel", function () { dragging = false; });
    choose(state.id);
  }

  init();
})();

