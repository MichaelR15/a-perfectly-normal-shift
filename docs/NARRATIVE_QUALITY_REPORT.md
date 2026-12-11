# Narrative Quality Report — Chapter 8 Pilot (V0.5)

> **Purpose:** Editorial, structural and playtest audit of the V0.5 Chapter 8 conversation graph (`content/chapter8_v05.json`), evaluating authenticity, branching depth, reciprocal teasing, callbacks, accidental physical comedy, clinical interruptions and state-dependent handovers.

## 1. Quantitative Graph Metrics (V0.4 → V0.5)

| Metric | V0.4 | V0.5 | Notes |
| :--- | :---: | :---: | :--- |
| Total Chapter 8 conversation nodes | 116 | **191** | +75 nodes (+65%); every scene has ≥ 8 nodes (`08.01` has 68) |
| Total authored dialogue choices | 258 | **438** | +180 choices (+70%), all keyed to exact choice IDs & state |
| Automatic reaction beats (`autoExchange`) | — | **75** | Staged sequentially with `delayMs` & explicit `expression` tags |
| Distinct conversational topics (`topic`) | 8 | **15** | `normal_jinx`, `german_bet`, `rv_driving`, `station_coffee`, `innocence_admit`, `bullying_truce`, `innocence_trial`, `gaming_disasters`, `igm_revision`, `curb_brush`, `curb_pouch`, `who_moved_first`, `distraction_contest`, `victory_lap`, `handover_rush` |
| Explicit expression tags | Heuristic only | **12 authored moods** | `calm`, `serious`, `concerned`, `glare`, `talking`, `cheeky`, `smirk`, `laugh`, `surprised`, `flustered`, `deadpan`, `warm` |
| Layout choice styles (`choiceStyle`) | 1 uniform panel | **5 contextual styles** | `banter`, `rapid`, `personal`, `clinical`, `handover` |
| Validator permutations checked | 288 | **864** | 0 dangling nodes, 0 dead ends, 0 banned/fourth-wall phrases |

### Scene-by-Scene Path Depth

| Scene | Phase | Nodes | Choices | Shortest Path (turns) | Longest Path (turns) |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `08.01` | Phase A · Dispatch & Response | 68 | 156 | 6 | **15** (21+ spoken lines with auto-beats) |
| `08.02` | Phase B · Arrival & Equipment | 14 | 30 | 4 | 6 |
| `08.03` | Phase C · Initial Assessment | 10 | 24 | 5 | 6 |
| `08.04` | Phase D · On-Scene Care | 8 | 19 | 4 | 4 |
| `08.05` | Phase E · Loading & Departure | 21 | 34 | 4 | 4 |
| `08.06` | Phase E · Proximity & Teasing | 15 | 36 | 3 | 7 |
| `08.07` | Phase E · Competing Priorities | 16 | 39 | 4 | 5 |
| `08.08` | Phase E · Late Transport & Cues | 10 | 20 | 3 | 4 |
| `08.09` | Phase E · Pre-Arrival & Approach | 14 | 28 | 2 | 4 |
| `08.10` | Phase F · Interactive Handover | 15 | 52 | 4 | 7 |

## 2. Editorial Changes Made in V0.5
- **Removed invented private anecdotes:** Replaced the V0.4 four-pretzel bakery story and glass-door apology with established shared callbacks (`RV Cooked`, `Minecraft`, `IgM/IgG`, `Britishness`, `questionable German`, `Prince Corny`, `innocence` challenges) and enforced a validator blocklist (`pretzels`, `door`, `assessment panel`, `missed on the panel`).
- **More playful flirting, less repetitive bullying:** Expanded `08.01` with five distinct openers and three optional mid-drive sub-threads (innocence trial, Minecraft/gaming disasters, IgM/IgG pop quiz) via two natural bridge hubs (`pA_hub1_l_bridge_light` at the Untermainbrücke tram signal and `pA_hub2_l_sachsenhausen`).
- **Staged automatic beats:** Short reactions (`Impossible.`, `WOWWWW.`, `EXCUSE ME?`, `GIHIHI shut up.`) are delivered with `delayMs` and explicit `expression` tags so players read them one beat at a time rather than as a wall of text.
- **No blind convergence in `08.09` → `08.10`:** Pre-handover teasing choices set `convMemory.handoverPlan { leadSpeaker, style, temptedRush }`. Accepting Liv's dare (`l_u_start_it_test` or `m_ill_start_watch_me`) genuinely flips `08.10` so **Michael opens the handover** (`pF_01_m_opening_style`) instead of Liv.
- **Case-exact handover facts:** Placeholders (`{{onsetSummary}}`, `{{medsSummary}}`, `{{priorSummary}}`, `{{examSummary}}`) only resolve when actually asked during Phase C; unasked facts stay `"unverified"`.

## 3. Representative Verbatim Transcript Excerpts

### Excerpt A — Extended 15-Turn Response Journey (`08.01`, 21 Spoken Lines)
> **Leitstelle:** RTW 92/02: Einsatz Sachsenhausen, Schweizer Straße 14, zweiter Stock. 46-jähriger Patient, Schwindel und Schwächegefühl, ansprechbar.
> **Michael:** Surely this ones actually normal for once.
> **Liv:** Define normal.
> **Michael:** A shift where u dont bully me every five seconds.
> **Liv:** Impossible.
> **Michael:** WOWWWW.
> **Liv:** Fineee. Ill be nice for five minutes.
> **Michael:** 19:37. Im timing it. Say one genuinely nice thing right now to start the clock.
> **Liv:** Nope, timer cancelled, cant do it while ur grinning like that.
> **Michael:** Four seconds! New station record.
> **Liv:** GIHIHI shut up.
> **Scene:** Rain streaks across the windscreen as F-RK 9202 slows for the tram signal at the Sachsenhausen end of Untermainbrücke.
> **Liv:** Tram crossing. Quick medical pop quiz since ur looking smug — IgM or IgG first?
> **Michael:** IgM first — and why do I feel like ur setting a trap?
> **Liv:** Look, that diagram was badly labelled and Im standing by my critique.
> **Michael:** Purely storing ammunition for emergencies like this.
> **Liv:** Rolling up Schweizer now — still got thirty seconds for u to apologise for slandering my gaming skills.
> **Michael:** Ive never lost an argument to u in my life, I just tactically run out of road.
> **Liv:** 'Tactically run out of road' HA.
> **Liv:** Deal — prepare to get humbled twice in one evening. Pulling up outside number 14 now.
> **Michael:** Saved by the handbrake. Come on, second floor.

### Excerpt B — Accidental Physical Comedy on Arrival (`08.02`)
> **Scene:** Fine autumn drizzle beads on the RTW side door as tram bells chime two streets away and the warm brass entry lamp of Nr. 14 glows across wet cobbles.
> **Liv:** Classic Sachsenhausen Altbau — tall ceilings, zero lift. Pass me the C3 handle—
> **Scene:** Both reach into the lit equipment locker at once; Michael’s fingers close squarely over Liv’s on the Corpuls carry grip.
> **Michael:** Ohhh, if ur hands were freezing u couldve just asked.
> **Liv:** EXCUSE ME?
> **Liv:** Okay my hands ARE freezing actually, blame the October rain. Come on, buzzers clicking.
> **Michael:** Eight kilos is light work. Buzzer clicked — catch the heavy door before the latch times out.

### Excerpt C — Asymmetric Partner Recovery in Handover (`08.10`, `evening_a` → `excellent_detailed`)
> **Schwester Katja:** Guten Abend ihr zwei — Platz zwei ist frei. Was bringt ihr mir? *(Good evening you two — bay two is free. What have you brought me?)*
> **Liv:** Evening Katja — routine dizziness transport, responsive the whole ride, straightforward admission.
> **Schwester Katja:** Moment — so schnell kommt ihr mir nicht davon. Seit wann besteht der Schwindel, und was wissen wir zu Medikamenten und Werten? *(Hold on — youre not escaping that fast. Since when has he had the dizziness, and what do we know about medications and vitals?)*
> **Michael:** Fair, sorry Katja — pulling up our chart: brief positional dizziness standing quickly from his desk around 19:10 that settled once seated; no regular medications, NKDA, only two coffees all day (flag none); baseline C3 pressure 125/79.
> **Schwester Katja:** Und der Verlauf unterwegs? Wann wurde der Blutdruck zuletzt kontrolliert, und gab es Veränderungen? *(And the course during transport? When was his blood pressure last checked, and were there any changes?)*
> **Liv:** Straight from the Corpuls C3 memory: initial NIBP 125/79, latest 123/78 at HR 77 (2 checks logged), zero unmonitored gaps.
> **Schwester Katja:** Sauber und strukturiert, danke euch beiden. Einmal Unterschrift aufs Protokoll, dann seid ihr frei. *(Clean and well structured, thank you both. One signature on the protocol and youre clear.)*
> **Michael:** Clean handover. Now — believe u promised me another argument outside Bay 2?
> **Liv:** GIHIHI walk back to the truck before Jonas leaves both of us here.

### Excerpt D — Unverified Claim / Bluff Caught by Patient & Nurse (`08.10` → `unverified_claims`)
> **Michael:** Simple positional dizziness, takes zero regular medications and has no allergies.
> **Markus Lindner:** Ähm... Entschuldigung, aber danach hatten Sie mich vorhin eigentlich gar nicht gefragt... *(Um... excuse me, you didnt actually ask me about that earlier...)*
> **Schwester Katja:** Moment mal — und der Corpuls-Speicher zeigt mir auch was anderes. Bitte übergebt mir nur, was ihr wirklich erhoben habt. Wir übernehmen ihn jetzt direkt. *(Hold on — and the Corpuls memory shows me something different too. Only hand over what you actually measured. Were taking over his care right now.)*
> **Liv:** No excuses — thats on us. Leaving the exact C3 log without assumptions.
> **Michael:** Our focus slipped when he needed us sharp. Lets reset properly before clearing.

### Excerpt E — Michael-Led Handover Triggered by `08.09` Dare (`08.10`, `handoverPlan.leadSpeaker = michael`)
> **Schwester Katja:** Guten Abend ihr zwei — Platz zwei ist frei. Wer übergibt mir den Patienten? *(Good evening you two — bay two is free. Whos handing over to me?)*
> **Michael:** Nabend Katja — Markus Lindner, 46: brief positional dizziness standing quickly from his desk around 19:10 that settled once seated; no regular medications, NKDA, only two coffees all day (flag none). Liv’s got the live C3 trend right alongside.

## 4. Remaining Narrative Limitations
- **Chapters 1–7 and 9–10** retain the V0.3/V0.4 structure; per the approval gate, only Chapter 8 has been upgraded to the V0.5 multi-node graph.
- **Mid-incident clinical scenes (`08.04`, `08.08`)** are intentionally more compact (4 turns max) to keep clinical task focus crisp, whereas `08.01` (up to 15 turns) and `08.06`/`08.10` (up to 7 turns) carry the deepest personal and handover branching.
- **User playtest still required:** Automated transcripts confirm naturalness and distinct branching, but subjective pacing and humour must be approved by the user in a personal playtest.
