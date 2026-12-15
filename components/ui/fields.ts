// Shared by native selects, price inputs and Radix controls, including portal content.
const surface = [
  "h-control min-w-0 rounded-small border border-control-border",
  "bg-surface px-(--field-inset)",
  "text-label leading-(--leading-ui) text-text",
].join(" ");
const feedback = [
  "transition-[background-color,border-color] duration-(--motion-fast)",
  "ease-(--ease-out) enabled:hover:border-primary",
  "focus-visible:outline-2 focus-visible:outline-offset-2",
  "focus-visible:outline-primary-dark",
].join(" ");
export const field = `${surface} ${feedback}`;
export const inputField = [
  field,
  "disabled:cursor-not-allowed disabled:bg-disabled",
  "disabled:text-muted-readable disabled:opacity-100",
  "aria-invalid:border-error",
].join(" ");
