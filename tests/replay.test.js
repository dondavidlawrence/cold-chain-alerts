// Run with: node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const C = require(path.join(__dirname, "..", "replay.js"));

const ship = (id) => C.getShipment(id);
const run = (id, settings = C.DEFAULTS, acks = {}) => C.evaluate(ship(id), settings, acks);
const clocks = (res) => res.alerts.map((a) => `${a.kind}@${C.clock(a.t)}`);

test("each shipment has readings every 5 minutes for 10 hours", () => {
  for (const s of C.SHIPMENTS) {
    assert.equal(s.data.length, 121, s.id);
    s.data.forEach((r, i) => assert.equal(r.t, i * 5));
  }
});

test("the same shipment replays the same way every time", () => {
  const a = run("sustained"), b = run("sustained");
  assert.deepEqual(clocks(a), clocks(b));
  assert.deepEqual(a.minutes, b.minutes);
});

test("door spike: out of range for 20 min, no alert at the example 30 min delay", () => {
  const r = run("door-spike");
  assert.equal(r.minutes.out, 20);
  assert.equal(r.alerts.length, 0);
  assert.equal(r.verdict.key, "brief");
  assert.equal(r.quietExcursions.length, 1);
});

test("door spike: a 15 min delay turns the same normal stop into an alert", () => {
  const r = run("door-spike", { ...C.DEFAULTS, delayMin: 15 });
  assert.deepEqual(clocks(r), ["temperature@10:05"]);
  assert.equal(r.alerts[0].t - r.alerts[0].runStartT, 15);
});

test("door spike: the door shows open while the reading jumps", () => {
  const out = ship("door-spike").data.filter((r) => r.temp > 8);
  assert.ok(out.length >= 3);
  assert.ok(out.some((r) => r.door === 1));
});

test("sustained excursion: alert fires exactly the delay after the reading leaves range", () => {
  for (const delay of [0, 15, 30, 60]) {
    const r = run("sustained", { ...C.DEFAULTS, delayMin: delay });
    const t = r.alerts.filter((a) => a.kind === "temperature");
    assert.equal(t.length, 1, `delay ${delay}`);
    assert.equal(t[0].t - t[0].runStartT, delay);
  }
  const r = run("sustained");
  assert.equal(r.verdict.key, "excursion");
  assert.ok(r.minutes.out >= 180, "out of range for hours");
  assert.equal(r.minutes.unknown, 0);
});

test("a higher example limit changes when the same excursion alerts, or whether it does", () => {
  const base = run("sustained").alerts[0].t;
  const higher = run("sustained", { ...C.DEFAULTS, high: 12 }).alerts[0].t;
  assert.ok(higher > base);
  assert.equal(run("door-spike", { ...C.DEFAULTS, high: 15, delayMin: 0 }).alerts.length, 0);
});

test("silent sensor: missing readings count as unknown, never as in range", () => {
  const r = run("silent");
  assert.equal(r.gaps.length, 1);
  assert.equal(r.minutes.unknown, r.gaps[0].durationMin);
  assert.equal(r.minutes.in + r.minutes.out + r.minutes.unknown, 121 * 5);
  assert.equal(r.verdict.key, "unknown");
  assert.equal(r.worstCaseOutMin, r.minutes.out + r.minutes.unknown);
  assert.equal(C.statusOf({ temp: null }, r.settings), "unknown");
});

test("silent sensor: the no-data alert fires on time and the out-of-range return is flagged", () => {
  const r = run("silent");
  const g = r.gaps[0];
  const nd = r.alerts.find((a) => a.kind === "no-data");
  assert.equal(nd.t, g.lastSeenT + 30);
  assert.ok(g.resumedStatus === "high");
  assert.ok(r.excursions[0].afterGap);
  assert.equal(clocks(run("silent", { ...C.DEFAULTS, noDataMin: 60 }))[0], `no-data@${C.clock(g.lastSeenT + 60)}`);
});

test("a gap breaks an out-of-range run: the delay can't be confirmed across unknown time", () => {
  const fake = { ...ship("silent"), data: [
    { t: 0, temp: 9, door: 0 }, { t: 5, temp: 9, door: 0 }, { t: 10, temp: null, door: null },
    { t: 15, temp: 9, door: 0 }, { t: 20, temp: 9, door: 0 }, { t: 25, temp: 4, door: 0 }] };
  const r = C.evaluate(fake, { ...C.DEFAULTS, delayMin: 15 });
  assert.equal(r.excursions.length, 2);
  assert.equal(r.alerts.filter((a) => a.kind === "temperature").length, 0);
});

test("a visitor's acknowledgment replaces the fictional dispatcher's", () => {
  const first = run("sustained").alerts[0];
  assert.match(first.ack.by, /fictional/);
  const mine = run("sustained", C.DEFAULTS, { [first.id]: { by: "Pat (visitor)", t: first.t + 2 } }).alerts[0];
  assert.equal(mine.ack.by, "Pat (visitor)");
  assert.equal(mine.ackAfterMin, 2);
});

test("bad limits are refused with a plain message", () => {
  const r = run("sustained", { low: 8, high: 2 });
  assert.equal(r.ok, false);
  assert.match(r.error, /below/);
});

test("handoff says what's known, what's missing and who owns the next step, and leaves disposition to QA", () => {
  const h = C.handoff(ship("silent"), run("silent"));
  for (const part of ["What happened:", "Alerts:", "What's known:", "What's missing:", "Next step and owner:"]) assert.ok(h.includes(part), part);
  assert.match(h, /unknown, not in range/);
  assert.match(h, /QA: decide what happens to the product/);
  assert.match(h, /fictional/);
  const clean = C.handoff(ship("door-spike"), run("door-spike"));
  assert.match(clean, /Nothing: a reading arrived every 5 minutes/);
});


test("ownership is separate from acknowledgement and never resets the deadline",()=>{
 const s=ship("silent"),r=run("silent"),a=r.alerts[0].t;
 const waiting=C.ownership(s,r,30,"none",r.end);assert.equal(waiting.accepted,null);assert.equal(waiting.deadline,a+30);assert.match(C.ownershipText(waiting),/Handoff remains incomplete/);
 const timely=C.ownership(s,r,30,"backup",r.end);assert.equal(timely.attempts[1].t,a+15);assert.equal(timely.accepted.t,a+20);assert.equal(timely.overdue,false);
 const late=C.ownership(s,r,30,"late",r.end);assert.equal(late.deadline,a+30);assert.equal(late.accepted.t,a+35);assert.equal(late.overdue,true);
});
test("separate local logger evidence never fills the original unknown telemetry gap",()=>{
 const s=ship("connectivity"),r=run("connectivity");assert.ok(r.gaps.length);assert.match(s.localEvidence.text,/does not establish/);assert.match(C.handoff(s,r),/unknown, not in range/);
});
