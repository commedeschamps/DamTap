import Fuse from "fuse.js";
import type { Offer } from "../features/offers/model/offer";
import {
  categorySearchAliases,
  offerSearchAliases,
} from "../data/search-aliases";

const latinLetters: Record<string, string> = {
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  д: "d",
  е: "e",
  ё: "yo",
  ж: "zh",
  з: "z",
  и: "i",
  й: "y",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ф: "f",
  х: "kh",
  ц: "ts",
  ч: "ch",
  ш: "sh",
  щ: "shch",
  ъ: "",
  ы: "y",
  ь: "",
  э: "e",
  ю: "yu",
  я: "ya",
  ә: "a",
  ғ: "g",
  қ: "q",
  ң: "n",
  ө: "o",
  ұ: "u",
  ү: "u",
  һ: "h",
  і: "i",
};
const englishKeys = "`qwertyuiop[]asdfghjkl;'zxcvbnm,.";
const russianKeys = "ёйцукенгшщзхъфывапролджэячсмитьбю";
const normalize = (value: string) =>
  value.toLocaleLowerCase("ru").replaceAll("ё", "е").normalize("NFKC");
const transliterate = (value: string) =>
  [...value].map((char) => latinLetters[char] ?? char).join("");
const words = (value: string) =>
  normalize(value).match(/[\p{L}\p{N}]+/gu) ?? [];

function switchLayout(value: string, from: string, to: string) {
  return [...value.toLocaleLowerCase("ru")]
    .map((char) => {
      const index = from.indexOf(char);
      return index < 0 ? char : to[index];
    })
    .join("");
}

type SearchDocument = { offer: Offer; terms: string[] };
const indexes = new WeakMap<Offer[], Fuse<SearchDocument>>();

function getIndex(offers: Offer[]) {
  let index = indexes.get(offers);
  if (!index) {
    index = new Fuse(
      offers.map((offer) => {
        const text = [
          offer.title,
          offer.venue,
          offer.district,
          offer.address,
          "Астана Astana",
          offerSearchAliases[offer.id] ?? "",
          categorySearchAliases[offer.category] ?? "",
          categorySearchAliases[offer.subcategory ?? ""] ?? "",
        ].join(" ");
        return {
          offer,
          terms: [
            ...new Set([
              ...words(text),
              ...words(transliterate(normalize(text))),
            ]),
          ],
        };
      }),
      {
        keys: ["terms"],
        threshold: 0.3,
        ignoreLocation: true,
        ignoreFieldNorm: true,
        includeScore: true,
      },
    );
    indexes.set(offers, index);
  }
  return index;
}

/** All query words must match, in any order; different layouts are alternatives. */
export function searchOffers(offers: Offer[], query: string): Offer[] {
  if (!words(query).length) return offers;
  const index = getIndex(offers);
  const variants = new Set(
    [
      query,
      switchLayout(query, englishKeys, russianKeys),
      switchLayout(query, russianKeys, englishKeys),
    ].map(normalize),
  );
  const scores = new Map<Offer, number>();
  for (const variant of variants) {
    for (const text of new Set([variant, transliterate(variant)])) {
      const terms = words(text);
      if (!terms.length) continue;
      for (const result of index.search({
        $and: terms.map((term) => ({ terms: term })),
      })) {
        scores.set(
          result.item.offer,
          Math.min(scores.get(result.item.offer) ?? 1, result.score ?? 1),
        );
      }
    }
  }
  return [...scores.keys()].sort((a, b) => scores.get(a)! - scores.get(b)!);
}
