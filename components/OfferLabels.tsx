export function DiscountBadge({ discount }: { discount: number }) {
  return (
    <span
      className={[
        "discount pointer-events-none absolute top-3 left-3",
        "rounded-small bg-discount",
        "px-[9px] py-[5px] text-label leading-(--leading-ui) font-bold",
        "text-discount-text",
      ].join(" ")}
    >
      −{discount}%
    </span>
  );
}

export function ImageCaption({ children }: { children: string }) {
  return (
    <span className="image-caption absolute right-2 bottom-2 rounded-small bg-white px-2 py-1 text-caption text-muted-readable">
      {children}
    </span>
  );
}
