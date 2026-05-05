# ADR-001: Use Playwright for Google Meet Browser Automation

**Date:** 2026-05-05  
**Status:** Approved  
**Deciders:** Council of Ten (DECISION-20260505-001)  
**References:** BFS-02, DFS-01

---

## Context

We need a browser automation tool to programmatically join Google Meet sessions, interact with the pre-join screen, and inject audio capture scripts. The primary candidates are Puppeteer (Google), Playwright (Microsoft), Selenium (legacy), and native WebRTC clients.

## Decision

We will use **Playwright** with Chromium for Google Meet automation.

## Consequences

### Positive
- Auto-wait actionability checks reduce flaky failures vs. Puppeteer's manual waits.
- Modern `headless: 'new'` supports audio output in headless mode.
- Browser context isolation enables clean session separation.
- Active Microsoft maintenance with regular releases.

### Negative
- Heavier dependency than Puppeteer (~10MB larger install).
- Stealth plugin ecosystem is smaller than Puppeteer's.
- Still subject to Google Meet anti-bot detection.

## Alternatives Considered

| Alternative | Rejected Because |
|---|---|
| Puppeteer | Manual wait patterns cause flakiness; less reliable auto-wait. |
| Selenium | Slower; heavier; outdated for modern SPAs. |
| WebRTC-native client | Google Meet protocol is undocumented and changes frequently. |
| Managed browser (Browserbase) | Adds cost and latency; defer if self-hosted fails. |

## References

- BFS-02: Google Meet Automation Landscape
- DFS-01: Playwright + Google Meet Automation Deep Dive
- Firecrawl. (2026). *Playwright vs Puppeteer*. firecrawl.dev/blog/playwright-vs-puppeteer
