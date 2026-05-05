# ADR-004: Use Docker Compose on Single Cloud VM for Phase 1 Deployment

**Date:** 2026-05-05  
**Status:** Approved  
**Deciders:** Council of Ten (DECISION-20260505-001)  
**References:** BFS-05, DFS-04

---

## Context

The system must be cloud-deployable for the user's experimentation. Deployment options range from single-node Docker Compose to Kubernetes to managed PaaS (Fly.io, Railway) to managed browser services (Recall.ai).

## Decision

We will use **Docker Compose on a single cloud VM** for Phase 1 deployment.

## Consequences

### Positive
- Simplest operational model; single `docker-compose up -d` deployment.
- No Kubernetes complexity (no pods, services, ingress controllers).
- Co-located backend + frontend + Redis on one host.
- Bot containers spawned dynamically by backend.
- Fits within a $15-50/month VM budget.

### Negative
- Single point of failure.
- No horizontal scaling beyond VM capacity (~5-10 concurrent sessions).
- Manual VM management (OS updates, security patches).
- No auto-recovery if VM crashes.

## Scaling Path

| Phase | Load | Architecture |
|---|---|---|
| 1 (now) | 5-10 sessions | Docker Compose, single VM |
| 2 | 20-50 sessions | Docker Swarm / K3s, 3 VMs |
| 3 | 100+ sessions | Kubernetes + HPA + GPU nodes |
| 4 | Unlimited | Managed service (Recall.ai, Vexa) |

## Alternatives Considered

| Alternative | Rejected Because |
|---|---|
| Kubernetes | Overkill for 5-10 sessions; adds massive operational complexity. |
| Fly.io / Railway | Serverless timeouts incompatible with long-running bots; higher cost at scale. |
| Managed browser (Recall.ai) | Defeats the purpose of building our own system for experimentation. |
| Docker Swarm | Slightly better than Compose but adds orchestration overhead without need. |

## References

- BFS-05: Cloud Deployment Patterns for Browser Automation
- DFS-04: Cloud Deployment Architecture Deep Dive
- Vexa-ai. (2025). *Vexa Architecture*. GitHub: Vexa-ai/vexa
