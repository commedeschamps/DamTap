import type { StaticImageData } from "next/image";
import croissant from "../public/images/food/chocolate-croissant.webp";
import bowl from "../public/images/food/chicken-quinoa-bowl.webp";
import tomYum from "../public/images/food/tom-yum.webp";
import rolls from "../public/images/food/sushi-rolls.webp";
import cake from "../public/images/food/red-velvet-cake.webp";
import samsa from "../public/images/food/beef-samsa.webp";
import salad from "../public/images/food/vegetable-quinoa-salad.webp";
import soup from "../public/images/food/seafood-soup.webp";

const photos: Record<string, StaticImageData> = {
  "/images/food/chocolate-croissant.webp": croissant,
  "/images/food/chicken-quinoa-bowl.webp": bowl,
  "/images/food/tom-yum.webp": tomYum,
  "/images/food/sushi-rolls.webp": rolls,
  "/images/food/red-velvet-cake.webp": cake,
  "/images/food/beef-samsa.webp": samsa,
  "/images/food/vegetable-quinoa-salad.webp": salad,
  "/images/food/seafood-soup.webp": soup,
};

// Next generates tiny blur previews at build time; no full-size image enters JS.
export function offerImageProps(path: string) {
  const photo = photos[path];
  return photo ? { src: photo, placeholder: "blur" as const } : { src: path, placeholder: "empty" as const };
}
