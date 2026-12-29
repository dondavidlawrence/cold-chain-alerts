# Cold Chain Replay

**[Try the demo](https://donalddlawrence.com/cold-chain-replay.html)** — Replay fictional refrigerated shipment scenarios and build a shift handoff; not a product release decision.

**Is this an excursion, or do we just not know?**

A one-page replay of four fictional refrigerated shipments. Temperature, door events and readings sit on one timeline. Change the temperature limit and the alert delay, replay the same shipment, and see when the alert fired, how long the reading was out of range and who acknowledged it. Every replay ends with a handoff note you can copy: what happened, what's known, what's missing and who owns the next step.

![The silent-sensor shipment: the logger goes quiet for 2 hours 20 minutes and comes back above the limit](docs/silent-sensor.png)

> **Simulated data and fictional limits only.** Every shipment, trailer, person and reading on this page is made up by `replay.js`. No carrier's, shipper's or device maker's data is used. The default limit of 2.0 to 8.0 °C is an example setting, not a rule for any product: a real limit comes from the product's labeling and the shipper's own quality procedures. (2 to 8 °C is the familiar refrigerated range; the European Pharmacopoeia's "Refrigerator: 2 °C to 8 °C" and WHO's "Store at 2°-8°C" are both quoted in [ECA Academy's GMP News, September 26, 2018](https://www.gmp-compliance.org/gmp-news/ambient-room-temperature-cold-what-is-what).)

## Why I built it

Most temperature alerts answer one question: is the reading above the limit? The harder calls in refrigerated freight are the ones in between:

- A door opens for a delivery and the air reading jumps past the limit for 20 minutes. Is that an excursion, or a normal stop?
- The logger stops reporting for two hours. A dashboard that shows the last good reading makes the load look fine. It isn't fine. It's unknown.
- An alert fires at 11:10. Did anyone see it, and when?

This page is built around those questions. The rule it never breaks: **a missing reading means unknown, not in range.**

## What you can do on the page

1. **Pick a shipment.**
   - **Brief door-opening spike:** a 20-minute delivery stop on a warm day.
   - **Sustained excursion:** the reefer unit stops cooling mid-morning and the air warms for hours until the driver restarts it.
   - **Sensor stops reporting:** the logger goes silent for 2 hours 20 minutes and comes back above the limit.
   - **Connectivity gap with recovered evidence:** a separate fictional local logger sample and gateway outage log arrive after the remote gap; missing telemetry remains unknown.
2. **Set the rules.** Low and high limit, the alert delay (how long the reading must stay out of range before an alert) and the no-data alert (how long with no reading before an alert). A line under the settings compares what happens with your rules and with the example settings, on the same shipment.
3. **Replay it.** Play, pause, skip to the end, or click and drag the timeline. When an alert fires the replay pauses, and you can acknowledge it under your own name. If you don't, the shipment's fictional dispatcher does a few minutes later, and the log shows who and when.
4. **Escalation ownership.** Choose a shipment-specific decision deadline and a fictional response pattern. The first alert starts one clock. Record primary and backup contact attempts separately from named acceptance. An unassigned issue remains open; a late response does not erase the missed deadline. No product release decision is made.
5. **Copy the handoff.** At the end of the shipment the page writes a plain-text note for an email, ticket or shift log. It leaves the product decision to a person.

## What each shipment shows

At the example settings (2.0 to 8.0 °C, alert after 30 minutes out of range, no-data alert after 30 minutes):

| Shipment | Out of range | No readings | Alert | Acknowledged | Answer |
|---|---|---|---|---|---|
| Brief door-opening spike | 20 min (09:50 to 10:10) | none | none | nothing to acknowledge | Brief out-of-range reading |
| Sustained excursion | 3 h 50 min (10:40 to 14:30) | none | out of range, 11:10 | 11:18, 8 min later | Excursion |
| Sensor stops reporting | 10 min after the gap | 2 h 20 min (10:20 to 12:40) | no data, 10:45 | 10:57, 12 min later | We don't know |

**Same shipment, new rules.** The alert delay is a trade-off, and the replay makes it visible:

| Alert delay | Door spike (a normal stop) | Sustained excursion |
|---|---|---|
| Right away | alert at 09:50 | alert at 10:40 |
| 15 min | alert at 10:05 | alert at 10:55 |
| 30 min (example) | no alert | alert at 11:10 |
| 60 min | no alert | alert at 11:40 |

A short delay warns dispatch sooner on a real problem, and also turns every delivery stop into an alert. That's how alarm fatigue starts:

![The door-spike shipment with a 15 minute alert delay: a normal delivery stop raises an alert](docs/door-spike-15-min-delay.png)

![The sustained excursion: alert at 11:10, acknowledged at 11:18, back in range at 14:30](docs/sustained-excursion.png)

## The rules, exactly

- **Status of a reading:** above the high limit, below the low limit, in range, or **unknown** when no reading arrived. Unknown time is never added to in-range time.
- **Out-of-range alert:** fires when readings have been out of range, with no gap, for at least the alert delay. A gap breaks the run, because nobody can confirm the reading stayed out during unknown time. One alert per run.
- **No-data alert:** fires when nothing has arrived from the logger for the no-data time.
- **Worst case:** observed out-of-range time plus all unknown time. The data can't rule it out, so the handoff says so.
- **Answer:** "We don't know" when part of the trip has no readings and either nothing else went wrong or the first readings after the gap were out of range; "Excursion" when an out-of-range alert fired; "Brief out-of-range reading" when the reading left range but came back before the delay; "In range" otherwise.

## Example handoff

From the sensor-stops-reporting shipment at the example settings:

```
Temperature handoff: DEMO-103 (fictional shipment for a demo)
Fictional lane: Warehouse North to Hospital 2
Example limit: 2.0 °C to 8.0 °C. Out-of-range alert after 30 min. No-data alert after 30 min.

Status: We don't know. The logger was silent for part of the trip, and the first readings after the gap were out of range. Missing readings can't be counted as in range.

What happened:
- No readings from 10:20 to 12:40 (2 h 20 min). Last reading before: 4.8 °C. First reading after: 9.4 °C (out of range).
- The first reading after the gap, at 12:40, was above 8.0 °C and stayed out until 12:50: 10 min of readings out of range. Highest 9.4 °C (48.9 °F).

Alerts:
- No-data alert at 10:45. Acknowledged by J. Lindqvist, dispatcher (fictional) at 10:57, 12 min later.

What's known:
- 7 h 35 min of readings in range, 10 min out of range.
- Highest reading 9.4 °C (48.9 °F) at 12:40; lowest 3.7 °C (38.7 °F) at 09:25.
- Readings are trailer air temperature, not product temperature. Product usually changes more slowly than air.

What's missing:
- 2 h 20 min with no readings and no door data. Treat it as unknown, not in range.
- Worst case, the air was out of range for up to 2 h 30 min. The data can't rule that out.
- The reefer unit's own data download may cover the gap.

Next step and owner:
- Dispatch: confirm the reefer unit and logger are working now and get the driver's account.
- Dispatch: request the reefer unit's data download for the missing time.
- QA: decide what happens to the product (release, hold or reject). This log does not make that call.
```

## What it doesn't do

- **It doesn't decide what happens to the product.** Whether a load is released, held or rejected after an excursion depends on the product's stability data and the shipper's procedures. The handoff names QA as the owner of that call.
- **It doesn't measure product temperature.** The readings are trailer air. Product changes more slowly than air, which is why a short door spike usually matters less than it looks. The page says so instead of guessing.
- **It doesn't fill gaps.** No interpolation, no "last known good" value carried forward.
- **It isn't tuned to any device.** The 5-minute reading interval, the limits and the delays are example settings for the demo.

## How the shipments are made

`replay.js` builds each shipment from simple trailer physics with a fixed random seed, so every replay is identical: the walls leak heat toward the outside air, an open door swaps air with the outside quickly, and a working reefer unit pulls the air back to its setpoint. The logger reports the air temperature (with a little noise, rounded to 0.1 °C) and the door sensor every 5 minutes, unless it goes silent.

## Run it

Open `index.html` in a browser. There is no build step and nothing is sent anywhere.

Run the tests (Node 18 or later):

```bash
node --test
```

15 tests check the rules and escalation ownership: alerts fire exactly the delay after the reading leaves range, a 15-minute delay turns the door spike into an alert, missing readings are counted as unknown and never as in range, a gap breaks an out-of-range run, a visitor's acknowledgment replaces the fictional dispatcher's, bad limits are refused, and the handoff always says what's missing and leaves the product decision to QA.

## Put it online with GitHub Pages

1. Make the repository public.
2. Open **Settings > Pages**, set **Source** to *Deploy from a branch*, pick `main` and `/ (root)`, and save.
3. The page appears at `https://dondavidlawrence.github.io/cold-chain-alerts/` within a few minutes.

## Files

```
index.html            the page and its styles
replay.js             the four shipments, the alert rules, escalation ownership and the handoff; no dependencies, runs in the browser and in Node
app.js                the replay: controls, timeline drawing, acknowledgments, copy button
tests/replay.test.js  15 checks on the rules, ownership and the handoff
docs/                 the timeline images in this README, drawn by the page itself
```

## Ownership and permissions

Project by Donald Lawrence. © 2026 Donald Lawrence, to the extent protected by applicable law. All rights reserved except as expressly licensed or otherwise permitted by law. Publicly available for portfolio review and exploration; sharing a link is welcome. There is no general license to reproduce, redistribute or commercialize protectable original material. Existing licenses, third-party terms, GitHub's terms and lawful uses remain unaffected. For reuse permissions or a commercial pilot, see [portfolio ownership and permissions](https://donalddlawrence.com/permissions.html).
