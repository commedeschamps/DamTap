"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";
import { offerImageProps } from "@/lib/offer-images";

export default function OfferImage({
  path,
  alt,
  ...props
}: Pick<
  ImageProps,
  "alt" | "fill" | "sizes" | "priority" | "loading" | "onLoad"
> & {
  path: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed || !path)
    return (
      <span className="photo-unavailable absolute inset-0 grid place-items-center text-muted-readable">
        Фото недоступно
      </span>
    );
  return (
    <Image
      {...offerImageProps(path)}
      {...props}
      alt={alt}
      onError={() => setFailed(true)}
    />
  );
}
