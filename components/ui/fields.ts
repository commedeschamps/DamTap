// Shared by text inputs and selection controls.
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
  "aria-invalid:border-error user-invalid:border-error",
].join(" ");

export const choiceRow = [
  "flex min-h-control min-w-0 cursor-pointer items-center gap-2",
  "rounded-small px-3 py-2 text-label font-semibold wrap-anywhere",
  "transition-colors duration-(--motion-fast) ease-(--ease-out)",
  "hover:bg-green-soft data-highlighted:bg-green-soft",
  "data-[selected=true]:bg-green-soft data-[selected=true]:text-primary-dark",
  "data-[state=checked]:bg-surface-subtle data-[state=checked]:text-primary-dark",
  "data-disabled:cursor-not-allowed data-disabled:opacity-50",
  "aria-disabled:cursor-not-allowed aria-disabled:opacity-50",
].join(" ");
