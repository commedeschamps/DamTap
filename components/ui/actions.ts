import motion from "./Actions.module.css";

const variants = {
  primary:
    "button-primary bg-primary text-white hover:bg-primary-dark hover:shadow-button active:bg-primary-dark",
  outline:
    "button-outline border-[1.5px] border-primary bg-white text-primary-dark hover:bg-sky-soft",
  custom: "",
};

const base = [
  "button inline-flex min-h-control items-center justify-center gap-2",
  "rounded-button px-6 py-3",
  "text-label leading-(--leading-ui) font-semibold whitespace-nowrap",
  "[&_svg]:shrink-0",
].join(" ");

export const pressable = [
  "transition-[background-color,color,box-shadow,opacity,scale]",
  "duration-(--motion-fast) ease-(--ease-out)",
  "motion-safe:enabled:active:scale-[0.98]",
  "motion-safe:enabled:active:duration-(--motion-instant)",
].join(" ");

// Share the visual contract without wrapping Link or Radix triggers.
export function buttonClass(
  variant: keyof typeof variants = "primary",
  extra = "",
) {
  return `${base} ${motion.button} ${variants[variant]} ${extra}`.trim();
}

export const iconButton = [
  "icon-button inline-flex size-control shrink-0 items-center",
  "justify-center rounded-pill bg-transparent",
  "hover:bg-green-soft",
  motion.icon,
].join(" ");

export const textLink = [
  "text-link inline-flex min-h-control items-center gap-2",
  "bg-transparent text-label whitespace-nowrap text-primary-dark",
  "hover:underline hover:underline-offset-4",
].join(" ");
