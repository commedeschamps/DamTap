# 005 — Tailwind-first hybrid styling architecture

Accepted 2026-12-14.

## Context

Tailwind v4 and semantic tokens were already installed. A global cascade mixed base
element rules, several generations of catalogue layouts and portal overrides.
Unlayered element styles could override utilities. Small changes required checking
unrelated routes.

## Decision

Use static Tailwind utilities for ordinary UI. Share typed variants across native
controls, links and Radix triggers. Extract React components for repeated markup.
Keep one CSS-first theme and layered base rules. Scope artwork, masks, animation
and complex selectors to their owning components. Reserve global exceptions for
document behavior, shared animations and third-party DOM.

## Alternatives and consequences

Global conventions alone leave ordering dependencies across routes. Modules for
every layout would duplicate the utility scale. Utilities alone would obscure
art direction and portal states. The hybrid approach reduces global coupling and
keeps responsive behavior visible in JSX. It adds class strings and module imports.
Review generated JS as well as CSS, keep class names discoverable and check the
cascade at layer boundaries.

## Migration

Capture the working UI, then move layout, controls, cards, catalogue, home and
remaining routes in separate passes. Compare rendered states after each pass.
Remove selectors only after checking consumers and dynamic states. Preserve
artwork, keyboard behavior, client boundaries and browser test hooks.
