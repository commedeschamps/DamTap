# ADR 001 — Feature packages in a modular monolith

Status: accepted, 2026-12-06.

Context: MarketplaceService mixed catalogue, reservations and partner onboarding in one flat package. The team needs understandable boundaries without operating several services.

Decision: separate feature services/controllers/records/repositories; keep one application and database. Enforce dependency direction and repository ownership with ArchUnit. Reservation may use the managed offer through an explicit transactional service method; controllers cannot depend on entities.

Alternatives: microservices add deployment/consistency burden; full clean-architecture interfaces and layers add little for current module size. Domain objects retain a small coupling to their creation records/shared HTTP errors. This is documented pragmatic coupling, not a claim of pure domain isolation. Add ports/layers when a real replacement/test seam warrants them.
