// Cold chain replay: the shipments and the alert rules. No dependencies, runs in the browser and in Node.
//
// Everything here is fictional: the shipments, the trailers, the people and the
// temperature limit. The 2.0 to 8.0 °C default is an example setting for the demo,
// not a rule for any product. A real limit comes from the product's own labeling
// and the shipper's quality procedures.
//
// The one idea this file is built around: a missing reading is unknown, not in range.
(function (root) {
  "use strict";

  var STEP_MIN = 5;
  var START_CLOCK_MIN = 6 * 60; // every fictional shipment starts at 06:00

  var DEFAULTS = { low: 2.0, high: 8.0, delayMin: 30, noDataMin: 30 };

  // ---------- small helpers ----------

  // Seeded random numbers so every replay of a shipment shows the same readings.
  function seeded(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function gauss(rand) {
    var u = Math.max(rand(), 1e-9), v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  function round1(x) { return Math.round(x * 10) / 10; }

  function clock(min) {
    var m = ((Math.round(min) + START_CLOCK_MIN) % (24 * 60) + 24 * 60) % (24 * 60);
    var h = Math.floor(m / 60), mm = m % 60;
    return (h < 10 ? "0" : "") + h + ":" + (mm < 10 ? "0" : "") + mm;
  }

  function span(min) {
    min = Math.round(min);
    if (min < 60) return min + " min";
    var h = Math.floor(min / 60), m = min % 60;
    return h + " h" + (m ? " " + m + " min" : "");
  }

  function later(min, suffix) { return min <= 0 ? "right away" : span(min) + suffix; }

  function toF(c) { return round1(c * 9 / 5 + 32); }
  function fmtC(c) { return c.toFixed(1) + " °C"; }
  function fmtCF(c) { return c.toFixed(1) + " °C (" + toF(c).toFixed(1) + " °F)"; }

  // ---------- the fictional shipments ----------
  //
  // Each one is built from the same simple trailer physics: the walls leak heat
  // toward the outside air, an open door swaps air with the outside quickly, and a
  // working reefer unit pulls the air back to its setpoint. The logger reports the
  // air temperature and the door sensor every 5 minutes, unless it goes silent.

  function build(spec) {
    var rand = seeded(spec.seed);
    var n = spec.hours * 60 / STEP_MIN + 1;
    var a = spec.setpoint;
    var readings = [];
    for (var k = 0; k < n; k++) {
      var t = k * STEP_MIN;
      var amb = spec.ambient(t);
      var door = spec.doorOpen(t);
      var unitOn = spec.unitOn(t);
      if (door) {
        a += (amb - a) * (1 - Math.exp(-STEP_MIN / spec.tauDoorMin));
      } else if (unitOn) {
        a += (spec.setpoint - a) * (1 - Math.exp(-STEP_MIN / spec.tauPullMin));
      } else {
        a += (amb - a) * (1 - Math.exp(-STEP_MIN / spec.tauWallMin));
      }
      var silent = spec.silent(t);
      readings.push({
        t: t,
        temp: silent ? null : round1(a + gauss(rand) * 0.12),
        door: silent ? null : (door ? 1 : 0)
      });
    }
    return readings;
  }

  function never() { return false; }
  function between(a, b) { return function (t) { return t >= a && t < b; }; }

  var SHIPMENTS = [
    {
      id: "door-spike",
      name: "Brief door-opening spike",
      shipment: "DEMO-101",
      lane: "Fictional lane: Warehouse North to Clinic 4",
      summary: "A normal delivery stop on a warm afternoon. The door is open 20 minutes and the air reading jumps, then the unit pulls it back down.",
      tryThis: "Set the alert delay to 15 min and replay. The same normal stop now raises an alert, which is how alarm fatigue starts.",
      responder: { by: "M. Okafor, dispatcher (fictional)", afterMin: 6 },
      notes: [{ t: 225, text: "Delivery stop at Clinic 4 (from the trip plan)" }],
      data: build({
        seed: 101, hours: 10, setpoint: 4.0, tauDoorMin: 35, tauPullMin: 12, tauWallMin: 300,
        ambient: function () { return 25; },
        doorOpen: between(225, 245),
        unitOn: function () { return true; },
        silent: never
      })
    },
    {
      id: "sustained",
      name: "Sustained excursion",
      shipment: "DEMO-102",
      lane: "Fictional lane: Warehouse North to Pharmacy 9",
      summary: "The reefer unit stops cooling mid-morning with the door shut. The air warms for hours until the driver restarts the unit.",
      tryThis: "Set the alert delay to 0 and to 60 min. The excursion is the same; only how much warning dispatch gets changes.",
      responder: { by: "M. Okafor, dispatcher (fictional)", afterMin: 8 },
      notes: [
        { t: 120, text: "Fuel stop (from the trip plan)" },
        { t: 480, text: "Driver reports the reefer unit restarted (phone call)" }
      ],
      data: build({
        seed: 102, hours: 10, setpoint: 4.0, tauDoorMin: 35, tauPullMin: 25, tauWallMin: 180,
        ambient: function (t) { return 18 + 10 * Math.min(1, t / 480); },
        doorOpen: between(120, 125),
        unitOn: function (t) { return t < 240 || t >= 480; },
        silent: never
      })
    },
    {
      id: "silent",
      name: "Sensor stops reporting",
      shipment: "DEMO-103",
      lane: "Fictional lane: Warehouse North to Hospital 2",
      summary: "The logger goes silent for over two hours. When readings come back, the first ones are above the limit, and nobody knows what happened in between.",
      tryThis: "Set the no-data alert to 60 min. The gap is the same, but dispatch hears about it half an hour later.",
      responder: { by: "J. Lindqvist, dispatcher (fictional)", afterMin: 12 },
      notes: [],
      data: build({
        seed: 103, hours: 10, setpoint: 4.0, tauDoorMin: 35, tauPullMin: 25, tauWallMin: 180,
        ambient: function (t) { return 16 + 4 * Math.min(1, t / 480); },
        doorOpen: between(210, 220),
        unitOn: function (t) { return !(t >= 260 && t < 395); },
        silent: between(260, 400)
      })
    }
  ];

  // Fourth, related shipment: a separate local logger and gateway record are
  // subsequently recovered. The original telemetry gap remains visibly unknown.
  SHIPMENTS.push({
    id:"connectivity", name:"Connectivity gap with recovered evidence",
    shipment:"DEMO-104", lane:"Fictional lane: Warehouse North to Clinic 7",
    summary:"The remote feed goes quiet. A later local logger sample and gateway log help distinguish a connectivity interruption; missing remote readings remain unknown.",
    tryThis:"Skip to end, then switch the response to Neither accepts. The recovered sample does not clear the handoff or replace missing remote readings.",
    responder:{by:"J. Lindqvist, dispatcher (fictional)",afterMin:12},
    notes:[{t:420,text:"Local logger sample and gateway outage log received (fictional evidence; not continuous coverage)"}],
    localEvidence:{t:420,text:"A separate local logger recorded 4.1 °C at 11:15, and the gateway recorded a connection outage during the remote gap. This supports a connectivity issue; one sample does not establish the whole interval, product temperature, or device health."},
    data:build({seed:104,hours:10,setpoint:4.0,tauDoorMin:35,tauPullMin:25,tauWallMin:180,ambient:function(){return 18;},doorOpen:never,unitOn:function(){return true;},silent:between(260,400)})
  });

  // Independent, deterministic example of dispatch contact and acceptance.
  // Neither an alert acknowledgment nor temperature recovery closes this issue.
  function ownership(shipment,res,deadlineMin,response,now){
    if(!res.ok || !res.alerts.length || res.alerts[0].t>now) return {active:false};
    var alert=res.alerts[0], deadline=alert.t+Math.max(1,Number(deadlineMin)||30);
    var primary="M. Okafor (fictional primary)", backup="J. Lindqvist (fictional backup)";
    var attempts=[{by:primary,t:alert.t}], backupAt=alert.t+Math.max(1,Math.floor((deadline-alert.t)/2));
    if(response!=="primary" && now>=backupAt) attempts.push({by:backup,t:backupAt});
    var acceptance=response==="primary"?{by:primary,t:alert.t+Math.min(5,deadline-alert.t)}:
      response==="backup"?{by:backup,t:backupAt+5}:response==="late"?{by:backup,t:deadline+5}:null;
    if(acceptance && acceptance.t>now) acceptance=null;
    return {active:true,alertT:alert.t,deadline:deadline,attempts:attempts,accepted:acceptance,
      overdue:acceptance?acceptance.t>deadline:now>=deadline,backup:backup};
  }
  function ownershipText(o){
    if(!o.active)return "No ownership escalation in this replay yet.";
    return "Contact attempted: "+o.attempts.map(function(a){return a.by+" at "+clock(a.t);}).join("; ")+
      ". Responsibility accepted: "+(o.accepted?o.accepted.by+" at "+clock(o.accepted.t):"Nobody; OPEN – escalate and obtain named ownership")+
      ". Original decision deadline: "+clock(o.deadline)+(o.overdue?" (MISSED)":"")+
      ". "+(o.accepted?"Owner must make or arrange the next decision; product disposition remains with QA.":"Handoff remains incomplete; do not treat attempted contact as ownership.");
  }
  function getShipment(id) {
    for (var i = 0; i < SHIPMENTS.length; i++) if (SHIPMENTS[i].id === id) return SHIPMENTS[i];
    return null;
  }

  // ---------- the rules ----------

  function cleanSettings(s) {
    s = s || {};
    function pick(v, d) { var n = typeof v === "number" ? v : parseFloat(v); return isFinite(n) ? n : d; }
    var out = {
      low: pick(s.low, DEFAULTS.low),
      high: pick(s.high, DEFAULTS.high),
      delayMin: Math.max(0, pick(s.delayMin, DEFAULTS.delayMin)),
      noDataMin: Math.max(STEP_MIN, pick(s.noDataMin, DEFAULTS.noDataMin))
    };
    if (out.low >= out.high) return { ok: false, error: "The low limit has to be below the high limit." };
    out.ok = true;
    return out;
  }

  function statusOf(r, s) {
    if (r.temp === null) return "unknown";
    if (r.temp > s.high) return "high";
    if (r.temp < s.low) return "low";
    return "in";
  }

  // Look at a whole shipment under one set of settings.
  //   readings: [{t, temp|null, door: 1|0|null}] every 5 minutes
  //   settings: {low, high, delayMin, noDataMin}
  //   acks:     {alertId: {by, t}} acknowledgments the visitor made; any alert
  //             without one is acknowledged by the shipment's fictional responder.
  function evaluate(shipment, settings, acks) {
    var s = cleanSettings(settings);
    if (!s.ok) return s;
    acks = acks || {};
    var R = shipment.data;
    var end = R[R.length - 1].t + STEP_MIN;

    var excursions = [];   // runs of readings out of range, with no gap inside
    var gaps = [];         // runs of missing readings
    var alerts = [];
    var minutes = { in: 0, out: 0, unknown: 0 };
    var peak = null, low = null;
    var run = null, gap = null;

    function closeRun(nextT, nextStatus) {
      if (!run) return;
      run.endT = nextT;
      run.durationMin = run.count * STEP_MIN;
      run.endsInGap = nextStatus === "unknown";
      run.endsAtTripEnd = nextStatus === null;
      excursions.push(run);
      run = null;
    }

    for (var i = 0; i < R.length; i++) {
      var r = R[i];
      var st = statusOf(r, s);

      if (st === "unknown") {
        minutes.unknown += STEP_MIN;
        closeRun(r.t, "unknown");
        if (!gap) gap = { startT: r.t, lastSeenT: i > 0 ? R[i - 1].t : null, count: 0 };
        gap.count++;
        continue;
      }

      if (gap) {
        gap.endT = r.t;
        gap.durationMin = gap.count * STEP_MIN;
        gap.resumedStatus = st;
        gap.resumedTemp = r.temp;
        gap.beforeTemp = gap.lastSeenT === null ? null : R[i - gap.count - 1].temp;
        gaps.push(gap);
        gap = null;
      }

      if (peak === null || r.temp > peak.temp) peak = { t: r.t, temp: r.temp };
      if (low === null || r.temp < low.temp) low = { t: r.t, temp: r.temp };

      if (st === "in") {
        minutes.in += STEP_MIN;
        closeRun(r.t, "in");
        continue;
      }

      minutes.out += STEP_MIN;
      if (run && run.direction !== st) closeRun(r.t, st);
      if (!run) {
        run = { startT: r.t, direction: st, count: 0, peak: r.temp, afterGap: i > 0 && R[i - 1].temp === null };
      }
      run.count++;
      if (st === "high" ? r.temp > run.peak : r.temp < run.peak) run.peak = r.temp;
      if (!run.alertId && r.t - run.startT >= s.delayMin) {
        run.alertId = "temp-" + run.startT;
        alerts.push({ id: run.alertId, kind: "temperature", t: r.t, runStartT: run.startT, direction: st,
                      temp: r.temp });
      }
    }
    closeRun(end, null);
    if (gap) {
      gap.endT = end; gap.durationMin = gap.count * STEP_MIN; gap.resumedStatus = null;
      gap.beforeTemp = gap.lastSeenT === null ? null : R[R.length - gap.count - 1].temp;
      gaps.push(gap);
    }

    // No-data alerts: nothing heard from the logger for noDataMin.
    gaps.forEach(function (g) {
      var lastSeen = g.lastSeenT === null ? -STEP_MIN : g.lastSeenT;
      var fireT = lastSeen + s.noDataMin;
      if (fireT < g.endT) {
        g.alertId = "nodata-" + g.startT;
        alerts.push({ id: g.alertId, kind: "no-data", t: fireT, gapStartT: g.startT, lastSeenT: g.lastSeenT });
      }
    });

    alerts.sort(function (a, b) { return a.t - b.t; });
    alerts.forEach(function (a) {
      var mine = acks[a.id];
      if (mine) a.ack = { by: mine.by, t: mine.t, visitor: true };
      else a.ack = { by: shipment.responder.by, t: a.t + shipment.responder.afterMin, visitor: false };
      if (a.ack.t > end) a.ack = null;
      a.ackAfterMin = a.ack ? a.ack.t - a.t : null;
    });

    // Short excursions that never reached the alert delay.
    var quiet = excursions.filter(function (e) { return !e.alertId; });

    return {
      ok: true,
      settings: s,
      end: end,
      excursions: excursions,
      quietExcursions: quiet,
      gaps: gaps,
      alerts: alerts,
      minutes: minutes,
      worstCaseOutMin: minutes.out + minutes.unknown,
      peak: peak,
      low: low,
      verdict: verdict(excursions, gaps, alerts),
      events: events(shipment, excursions, gaps, alerts)
    };
  }

  // One plain answer to "is this an excursion, or do we just not know?"
  function verdict(excursions, gaps, alerts) {
    var tempAlerts = alerts.filter(function (a) { return a.kind === "temperature"; });
    var unknownOut = gaps.some(function (g) { return g.resumedStatus === "high" || g.resumedStatus === "low"; });
    if (gaps.length && (unknownOut || !excursions.length)) {
      return { key: "unknown", title: "We don't know",
               text: "The logger was silent for part of the trip" +
                     (unknownOut ? ", and the first readings after the gap were out of range." : ".") +
                     " Missing readings can't be counted as in range." };
    }
    if (tempAlerts.length) {
      return { key: "excursion", title: "Excursion",
               text: "The reading stayed out of range longer than the alert delay." +
                     (gaps.length ? " Part of the trip also has no readings." : "") };
    }
    if (excursions.length) {
      return { key: "brief", title: "Brief out-of-range reading",
               text: "The reading left the range but came back before the alert delay. It's on the record either way." };
    }
    return { key: "in-range", title: "In range", text: "Every reading was inside the limit, with none missing." };
  }

  function events(shipment, excursions, gaps, alerts) {
    var ev = [];
    var R = shipment.data, prevDoor = 0;
    for (var i = 0; i < R.length; i++) {
      var d = R[i].door;
      if (d === null) continue;
      if (d === 1 && prevDoor !== 1) ev.push({ t: R[i].t, kind: "door", text: "Door opened" });
      if (d === 0 && prevDoor === 1) ev.push({ t: R[i].t, kind: "door", text: "Door closed" });
      prevDoor = d;
    }
    excursions.forEach(function (e) {
      ev.push({ t: e.startT, kind: "out",
                text: (e.afterGap ? "First reading after the gap is " : "Reading went ") +
                      (e.direction === "high" ? "above" : "below") + " the limit (" + fmtC(R[e.startT / STEP_MIN].temp) + ")" });
      if (!e.endsAtTripEnd && !e.endsInGap) ev.push({ t: e.endT, kind: "back", text: "Back in range after " + span(e.durationMin) });
    });
    gaps.forEach(function (g) {
      ev.push({ t: g.startT, kind: "gap", text: "Readings stopped: status unknown" });
      if (g.resumedStatus) ev.push({ t: g.endT, kind: "resume", text: "Readings resumed after " + span(g.durationMin) + " (" + fmtC(g.resumedTemp) + ")" });
    });
    alerts.forEach(function (a) {
      ev.push({ t: a.t, kind: "alert", alertId: a.id,
                text: a.kind === "no-data" ? "No-data alert: nothing from the logger since " + (a.lastSeenT === null ? "the start" : clock(a.lastSeenT))
                                           : "Out-of-range alert: " + (a.direction === "high" ? "above" : "below") + " the limit since " + clock(a.runStartT) });
      if (a.ack) ev.push({ t: a.ack.t, kind: "ack", alertId: a.id, text: "Acknowledged by " + a.ack.by + ", " + later(a.ackAfterMin, " after the alert") });
    });
    shipment.notes.forEach(function (n) { ev.push({ t: n.t, kind: "note", text: n.text }); });
    var order = { gap: 0, out: 1, resume: 1, alert: 2, ack: 3, back: 4, door: 5, note: 6 };
    ev.sort(function (a, b) { return a.t - b.t || order[a.kind] - order[b.kind]; });
    return ev;
  }

  // Compare the same shipment under the default settings, for the "same shipment, new rules" line.
  function compareToDefaults(shipment, settings) {
    var now = evaluate(shipment, settings, {});
    var base = evaluate(shipment, DEFAULTS, {});
    function describe(res) {
      if (!res.ok) return res.error;
      if (!res.alerts.length) return "no alert";
      return res.alerts.map(function (a) { return (a.kind === "no-data" ? "no-data alert at " : "out-of-range alert at ") + clock(a.t); }).join(", ");
    }
    return { now: describe(now), defaults: describe(base) };
  }

  // ---------- the handoff ----------

  function handoff(shipment, res) {
    if (!res.ok) return res.error;
    var s = res.settings;
    var L = [];
    L.push("Temperature handoff: " + shipment.shipment + " (fictional shipment for a demo)");
    L.push(shipment.lane);
    L.push("Example limit: " + fmtC(s.low) + " to " + fmtC(s.high) + ". Out-of-range alert after " + span(s.delayMin) +
           (s.delayMin === 0 ? " (right away)" : "") + ". No-data alert after " + span(s.noDataMin) + ".");
    L.push("");
    L.push("Status: " + res.verdict.title + ". " + res.verdict.text);
    L.push("");
    L.push("What happened:");
    var happened = [];
    if (!res.excursions.length && !res.gaps.length) happened.push({ t: 0, text: "Every reading from " + clock(0) + " to " + clock(res.end - STEP_MIN) + " was inside the limit." });
    res.excursions.forEach(function (e) {
      var where = e.direction === "high" ? "above " + fmtC(s.high) : "below " + fmtC(s.low);
      var how = e.endsInGap ? "until the readings stopped at " + clock(e.endT)
              : e.endsAtTripEnd ? "through the end of the readings"
              : "until " + clock(e.endT);
      happened.push({ t: e.startT, text: (e.afterGap ? "The first reading after the gap, at " + clock(e.startT) + ", was " : "Reading went ") + where +
             (e.afterGap ? "" : " at " + clock(e.startT)) + " and stayed out " + how + ": " + span(e.durationMin) +
             " of readings out of range. " + (e.direction === "high" ? "Highest " : "Lowest ") + fmtCF(e.peak) + "." });
    });
    res.gaps.forEach(function (g) {
      happened.push({ t: g.startT - 0.5, text: "No readings from " + clock(g.startT) + " to " + clock(g.endT) + " (" + span(g.durationMin) + ")." +
             (g.beforeTemp !== null ? " Last reading before: " + fmtC(g.beforeTemp) + "." : "") +
             (g.resumedStatus ? " First reading after: " + fmtC(g.resumedTemp) + (g.resumedStatus === "in" ? " (in range)." : " (out of range).") : "") });
    });
    shipment.notes.forEach(function (n) { happened.push({ t: n.t - 0.25, text: clock(n.t) + " " + n.text + "." }); });
    happened.sort(function (a, b) { return a.t - b.t; }).forEach(function (h) { L.push("- " + h.text); });
    L.push("");
    L.push("Alerts:");
    if (!res.alerts.length) L.push("- None. " + (res.quietExcursions.length ? "The out-of-range time was shorter than the alert delay." : ""));
    res.alerts.forEach(function (a) {
      var what = a.kind === "no-data" ? "No-data alert" : "Out-of-range alert";
      L.push("- " + what + " at " + clock(a.t) + ". " +
             (a.ack ? "Acknowledged by " + a.ack.by + " at " + clock(a.ack.t) + ", " + later(a.ackAfterMin, " later") + "."
                    : "Not acknowledged before the readings end."));
    });
    L.push("");
    L.push("What's known:");
    L.push("- " + span(res.minutes.in) + " of readings in range, " + span(res.minutes.out) + " out of range.");
    if (res.peak) L.push("- Highest reading " + fmtCF(res.peak.temp) + " at " + clock(res.peak.t) + "; lowest " + fmtCF(res.low.temp) + " at " + clock(res.low.t) + ".");
    L.push("- Readings are trailer air temperature, not product temperature. Product usually changes more slowly than air.");
    L.push("");
    L.push("What's missing:");
    if (!res.gaps.length) L.push("- Nothing: a reading arrived every 5 minutes.");
    else {
      L.push("- " + span(res.minutes.unknown) + " with no readings and no door data. Treat it as unknown, not in range.");
      L.push("- Worst case, the air was out of range for up to " + span(res.worstCaseOutMin) + ". The data can't rule that out.");
      L.push("- The reefer unit's own data download may cover the gap.");
    }
    L.push("");
    L.push("Next step and owner:");
    if (res.verdict.key === "in-range") {
      L.push("- No action on the load. Dispatch keeps this record with the shipment.");
    } else if (res.verdict.key === "brief") {
      L.push("- Dispatch keeps this record with the shipment. QA decides whether a brief out-of-range reading needs review under its procedure.");
    } else {
      L.push("- Dispatch: confirm the reefer unit and logger are working now and get the driver's account.");
      if (res.gaps.length) L.push("- Dispatch: request the reefer unit's data download for the missing time.");
      L.push("- QA: decide what happens to the product (release, hold or reject). This log does not make that call.");
    }
    return L.join("\n");
  }

  var api = {
    STEP_MIN: STEP_MIN, DEFAULTS: DEFAULTS, SHIPMENTS: SHIPMENTS,
    getShipment: getShipment, evaluate: evaluate, statusOf: statusOf, compareToDefaults: compareToDefaults,
    handoff: handoff, ownership: ownership, ownershipText: ownershipText, clock: clock, span: span, later: later, toF: toF, cleanSettings: cleanSettings
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ColdChain = api;
})(this);

