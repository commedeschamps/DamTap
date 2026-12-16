"use client";

import { Heart } from "lucide-react";
import type { ReactNode } from "react";
import Hint from "./Hint";
import { pressable } from "./ui/actions";

type Props = {
  favorite: boolean;
  onToggle: () => void;
  label: string;
  className: string;
  children?: ReactNode;
  hint?: string;
};

export default function FavoriteButton({
  favorite,
  onToggle,
  label,
  className,
  children,
  hint,
}: Props) {
  const button = (
    <button
      type="button"
      className={`${className} group/favorite ${children ? "" : pressable}`}
      aria-label={label}
      aria-pressed={favorite}
      onClick={onToggle}
    >
      <span
        className={[
          "favorite-glyph inline-flex shrink-0 items-center justify-center print:text-primary-dark",
          "motion-safe:transition-transform motion-safe:ease-(--ease-out)",
          "motion-safe:duration-(--motion-expressive)",
          "motion-safe:group-aria-pressed/favorite:scale-110",
          "motion-safe:group-active/favorite:scale-90",
          "motion-safe:group-active/favorite:duration-(--motion-instant)",
        ].join(" ")}
      >
        <Heart
          size={children ? 19 : 22}
          fill={favorite ? "currentColor" : "none"}
          aria-hidden="true"
        />
      </span>
      {children}
    </button>
  );
  return hint ? <Hint label={hint}>{button}</Hint> : button;
}
