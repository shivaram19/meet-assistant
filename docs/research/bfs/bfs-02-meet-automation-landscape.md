# BFS-02: Google Meet Automation Landscape

**Date:** 2026-05-05  
**Scope:** Methods for programmatically joining and interacting with Google Meet  
**Research Phase:** BFS — Breadth-First Landscape Mapping  
**References:** See inline citations

---

## 1. Executive Summary

Three primary approaches exist for automating Google Meet participation: (1) browser automation via CDP-based tools, (2) live caption scraping, and (3) WebRTC-native clients. Each differs in robustness, detection surface, audio access, and implementation complexity. This document maps all known approaches without depth commitment.

---

## 2. Approach Landscape

### 2.1 Browser Automation (CDP-Based)

**Tools:** Puppeteer (Google, 2017) [^1], Playwright (Microsoft, 2020) [^2], Selenium (legacy)

**Mechanism:** Control a full Chromium/Chrome instance via Chrome DevTools Protocol. Navigate to Meet URL, interact with DOM elements (pre-join screen, join button), and either scrape captions or inject audio capture scripts.

**Evidence of Viability:**
- Recall.ai published a PoC using Playwright + Node.js that successfully joins Meet, scrapes live captions, and persists transcripts [^3].
- Playwright vs. Puppeteer comparison shows Playwright has auto-wait reliability advantages and cross-browser support, while Puppeteer has deeper Chrome DevTools integration and a larger stealth plugin ecosystem [^2].
- Scrapingbee 2024 survey indicates Puppeteer + Playwright collectively comprise 34% of web scraping solutions [^2].

**Key Chrome Flags for Meet Automation:**
```
--no-sandbox                    # Required for Docker/root execution
--disable-dev-shm-usage         # Prevents /dev/shm exhaustion in containers
--use-fake-ui-for-media-stream  # Auto-allow camera/mic permissions
--use-fake-device-for-media-stream  # Use fake media (or real mic capture)
--autoplay-policy=no-user-gesture-required
```

**Anti-Bot Detection Surface:**
- Google Meet employs Google-wide bot detection (reCAPTCHA enterprise, behavioral fingerprinting).
- Advanced bots (43% of bad bot traffic in 2024) fully mimic human behavior with randomized mouse movements and residential proxies [^4].
- Headless Chrome has known detection vectors: `navigator.webdriver`, missing plugins, consistent viewport [^4].
- Mitigation: `--disable-blink-features=AutomationControlled`, stealth plugins, real user-agent, realistic mouse movements.

**Pros:** Full JavaScript execution; handles UI changes automatically; can access captions; well-documented.
**Cons:** Heavy per-session resource cost (~300-500MB RAM + CPU); detection risk; requires display server (Xvfb) in headless containers.

---

### 2.2 Live Caption Scraping (No Audio Capture)

**Mechanism:** Join Meet as a participant, enable live captions in the UI, and scrape the caption DOM elements in real time.

**Evidence:**
- Recall.ai's PoC uses this exact method: "Scrape captions from the DOM" [^3].
- Google Meet's live captions are generated server-side and rendered as HTML spans.

**Pros:** No audio capture complexity; no speaker diarization needed (captions are speaker-labeled in newer Meet versions); extremely low bandwidth.
**Cons:** Dependent on Google's caption UI remaining stable; captions may lag 1-3 seconds behind audio; speaker differentiation depends on Meet's own (unreliable) speaker labeling; no access to audio for external STT.

---

### 2.3 WebRTC-Native Client (No Browser)

**Mechanism:** Implement a minimal WebRTC client that connects directly to Google's meeting infrastructure using the meet URL's meeting code.

**Evidence:**
- No public documentation of Google Meet's signaling protocol exists. Meet uses proprietary extensions to standard WebRTC.
- Reverse-engineering efforts exist in the open-source community but are brittle and violate Terms of Service.

**Pros:** Lowest resource usage; no browser overhead; no detection surface.
**Cons:** Protocol is undocumented and changes frequently; likely violates Google Terms of Service; extremely high engineering effort.

**Verdict for Phase 1:** Rejected. Too high risk, too brittle.

---

### 2.4 Cloud Browser Services (Managed)

**Services:** Browserbase, Hyperbrowser, Browserless, Steel

**Mechanism:** Use a managed cloud browser infrastructure with CDP-over-WebSocket access.

**Evidence:**
- Hyperbrowser offers "stealth mode" and advanced stealth mode for bot detection evasion [^5].
- Sessions are isolated browser instances with WebSocket endpoints for Playwright/Puppeteer control.

**Pros:** No local browser management; built-in proxy/stealth; scalable session spawning.
**Cons:** Adds cost (~$0.01-0.05/minute); latency overhead; still subject to Meet anti-bot measures.

**Verdict for Phase 1:** Defer. Evaluate if self-hosted automation fails.

---

## 3. Comparative Matrix

| Approach | Resource Cost | Detection Risk | Audio Access | Speaker ID | Maintenance Burden |
|---|---|---|---|---|---|
| Playwright/Puppeteer | High | Medium | Yes (injected) | Via external STT | Medium |
| Caption Scraping | Low | Low | No | Via Meet UI | High (DOM fragility) |
| WebRTC Native | Very Low | Very Low | Yes | Via external STT | Extreme |
| Managed Browser | Medium | Medium | Yes | Via external STT | Low |

---

## 4. Open Questions for DFS

1. What is the exact resource footprint (RAM, CPU) of a single Meet session in Playwright?
2. Which Chrome flags enable real microphone passthrough (not fake devices) in a Docker container?
3. How does Google Meet's "Ask to join" vs "Join now" flow vary by meeting type (personal vs Workspace vs dial-in)?
4. What is the DOM structure of Google Meet captions, and how stable has it been over the past 12 months?
5. Can a single container run multiple isolated Chrome profiles concurrently?

---

## 5. References

[^1]: Google Chrome DevTools Team. (2017). *Puppeteer: A Node.js library to automate Chrome/Chromium*. GitHub: puppeteer/puppeteer.
[^2]: Firecrawl. (2026). *Playwright vs Puppeteer: Which Browser Automation Tool Should You Choose in 2026?* firecrawl.dev/blog/playwright-vs-puppeteer.
[^3]: Recall.ai. (2025). *google-meet-meeting-bot: PoC that joins a Google Meet, scrapes live captions, and summarizes*. GitHub: recallai/google-meet-meeting-bot.
[^4]: Articsledge. (2026). *What is a Bot? Types, Threats & Protection Guide*. articsledge.com. Citing Imperva Bad Bot Report 2025.
[^5]: Hyperbrowser. (2024). *Configuring Sessions*. hyperbrowser.ai/docs/sessions/create.
