import type { StaticImageData } from "next/image";
import croissant from "../public/images/food/chocolate-croissant.webp";
import bowl from "../public/images/food/chicken-quinoa-bowl.webp";
import tomYum from "../public/images/food/tom-yum.webp";
import rolls from "../public/images/food/sushi-rolls.webp";
import cake from "../public/images/food/red-velvet-cake.webp";
import samsa from "../public/images/food/beef-samsa.webp";
import salad from "../public/images/food/vegetable-quinoa-salad.webp";
import soup from "../public/images/food/seafood-soup.webp";

import seasonalFruitBox from "../public/images/food/seasonal-fruit-box.webp";
import yogurtCottageCheeseSet from "../public/images/food/yogurt-cottage-cheese-set.webp";
import beefDinnerSet from "../public/images/food/beef-dinner-set.webp";
import pantryGroceriesSet from "../public/images/food/pantry-groceries-set.webp";
import fruitJuiceSet from "../public/images/food/fruit-juice-set.webp";
import freshVegetableBox from "../public/images/food/fresh-vegetable-box.webp";
import dairyBreakfastSet from "../public/images/food/dairy-breakfast-set.webp";
import icedTeaSet from "../public/images/food/iced-tea-set.webp";
import margheritaPizza from "../public/images/food/margherita-pizza.webp";
import creamyChickenPasta from "../public/images/food/creamy-chicken-pasta.webp";
import classicCheesecake from "../public/images/food/classic-cheesecake.webp";
import redLentilSoup from "../public/images/food/red-lentil-soup.webp";

const photos: Record<string, StaticImageData> = {
  "/images/food/chocolate-croissant.webp": croissant,
  "/images/food/chicken-quinoa-bowl.webp": bowl,
  "/images/food/tom-yum.webp": tomYum,
  "/images/food/sushi-rolls.webp": rolls,
  "/images/food/red-velvet-cake.webp": cake,
  "/images/food/beef-samsa.webp": samsa,
  "/images/food/vegetable-quinoa-salad.webp": salad,
  "/images/food/seafood-soup.webp": soup,
  "/images/food/seasonal-fruit-box.webp": seasonalFruitBox,
  "/images/food/yogurt-cottage-cheese-set.webp": yogurtCottageCheeseSet,
  "/images/food/beef-dinner-set.webp": beefDinnerSet,
  "/images/food/pantry-groceries-set.webp": pantryGroceriesSet,
  "/images/food/fruit-juice-set.webp": fruitJuiceSet,
  "/images/food/fresh-vegetable-box.webp": freshVegetableBox,
  "/images/food/dairy-breakfast-set.webp": dairyBreakfastSet,
  "/images/food/iced-tea-set.webp": icedTeaSet,
  "/images/food/margherita-pizza.webp": margheritaPizza,
  "/images/food/creamy-chicken-pasta.webp": creamyChickenPasta,
  "/images/food/classic-cheesecake.webp": classicCheesecake,
  "/images/food/red-lentil-soup.webp": redLentilSoup,
};

// Next generates tiny blur previews at build time; no full-size image enters JS.
export function offerImageProps(path: string) {
  const photo = photos[path];
  return photo
    ? { src: photo, placeholder: "blur" as const }
    : { src: path, placeholder: "empty" as const };
}
