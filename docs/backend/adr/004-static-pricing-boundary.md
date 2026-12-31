# ADR 004 — Guarded static pricing strategy

Status: accepted, 2026-12-06. The original decision below documents the launch boundary. The API now also supports an [opt-in dynamic strategy](../../research/DYNAMIC_PRICING.md) under the same pricing guards.

Decision: PricingService owns eligibility/price guards and delegates only calculation to PricingStrategy. Ship StaticPricingStrategy only. Quote under the inventory lock, use Clock and whole-KZT money, store confirmed unit price in Reservation. New offers capture initial price/inventory and conservative minimum; legacy initial values remain absent.

Alternatives: an invented time curve or ML model lacks evidence and changes behavior; strategy checks alone could accidentally make expired food eligible. Generic plugin registries/configurable experiments are premature. Introduce data/history/versioned policies and evaluation before additional strategies.
