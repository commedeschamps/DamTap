"use client";

import styles from "./OfferSearch.module.css";
import { buttonClass, iconButton, textLink } from "@/components/ui/actions";
import Image from "next/image";
import { Command } from "cmdk";
import * as Popover from "@radix-ui/react-popover";
import { ArrowUpLeft, History, Search, Store, X } from "lucide-react";
import {
  forwardRef,
  useEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
} from "react";
import type { Coordinates } from "@/features/catalogue/model/filters";
import { useSuggestions } from "@/features/catalogue/api/useSuggestions";
import { formatPrice } from "@/features/offers/model/price";
import useSearchHistory from "./useSearchHistory";
import { offerImageProps } from "@/lib/offer-images";

type Props = {
  params: string;
  origin: Coordinates | null;
  query: string;
  hasFilters: boolean;
  onSearch: (query: string) => void;
};

// cmdk supplies the role and control IDs; the popover supplies its expanded state.
const SearchInput = forwardRef<
  HTMLInputElement,
  ComponentPropsWithoutRef<"input">
>(function SearchInput(props, ref) {
  return (
    <input
      {...props}
      ref={ref}
    />
  );
});

export default function OfferSearch({
  params,
  origin,
  query,
  hasFilters,
  onSearch,
}: Props) {
  const [open, setOpen] = useState(false);
  const { history, remember, clear } = useSearchHistory();
  const [draft, setDraft] = useState({ source: query, value: query });
  if (draft.source !== query) setDraft({ source: query, value: query });
  const value = draft.source === query ? draft.value : query;
  const input = useRef<HTMLInputElement>(null);
  const anchor = useRef<HTMLFormElement>(null);

  useEffect(() => {
    function keyboard(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey))
        return;
      if (document.querySelector('[role="dialog"][data-state="open"]')) return;
      event.preventDefault();
      input.current?.focus();
      setOpen(true);
    }
    window.addEventListener("keydown", keyboard);
    if (window.location.hash === "#catalogue-search") input.current?.focus();
    return () => window.removeEventListener("keydown", keyboard);
  }, []);

  function select(next: string) {
    setDraft({ source: query, value: next });
    onSearch(next);
    remember(next);
    setOpen(false);
  }
  const normalized = value.trim().toLocaleLowerCase("ru");
  const response = useSuggestions(params, origin, open ? value.trim() : "");
  const suggestions = response?.items ?? [];
  const venues = [...new Set(suggestions.map((offer) => offer.venue))]
    .filter(
      (venue) =>
        normalized && venue.toLocaleLowerCase("ru").includes(normalized),
    )
    .slice(0, 3);

  return (
    <Command
      label="Блюдо, заведение или адрес"
      shouldFilter={false}
      loop
      vimBindings={false}
      className="offer-search"
    >
      <Popover.Root
        open={open}
        onOpenChange={setOpen}
      >
        <Popover.Anchor asChild>
          <form
            ref={anchor}
            id="catalogue-search"
            className={[
              "catalogue-search flex min-h-[54px] items-center gap-3",
              "rounded-card border border-border bg-surface",
              "py-1 pr-1 pl-4 shadow-button",
              "transition-[border-color] duration-(--motion-control)",
              "ease-(--ease-out) phone:gap-1 phone:pl-3",
              styles.catalogueSearch,
            ].join(" ")}
            role="search"
            onKeyDown={(event) => {
              if (event.target !== input.current) event.stopPropagation();
            }}
            onSubmit={(event) => {
              event.preventDefault();
              select(value.trim());
            }}
          >
            <Search
              size={22}
              aria-hidden="true"
            />
            <Command.Input
              asChild
              ref={input}
              value={value}
              onValueChange={(next) => {
                setDraft({ source: query, value: next });
                setOpen(true);
              }}
              onFocus={() => setOpen(true)}
              onClick={() => setOpen(true)}
              onKeyDown={(event) => {
                if (event.key === "Home" || event.key === "End")
                  event.stopPropagation();
                if (event.nativeEvent.isComposing) return;
                if (event.key === "Escape" && open) {
                  event.preventDefault();
                  event.stopPropagation();
                  setOpen(false);
                }
                if (
                  (event.key === "ArrowDown" || event.key === "ArrowUp") &&
                  !open
                ) {
                  event.preventDefault();
                  setOpen(true);
                }
                if (event.key === "Enter" && !open) {
                  event.preventDefault();
                  select(value.trim());
                }
              }}
              placeholder="Найти блюдо, заведение или адрес..."
              maxLength={200}
              autoComplete="off"
              enterKeyHint="search"
            >
              <SearchInput
                className={[
                  "h-control min-w-0 flex-1",
                  "border-0 bg-transparent",
                  "text-label font-medium text-ellipsis text-text",
                  "phone:text-body phone:placeholder:text-caption",
                ].join(" ")}
                name="query"
                aria-keyshortcuts="Control+k Meta+k"
                aria-expanded={open}
              />
            </Command.Input>
            {value ? (
              <button
                type="button"
                className={`${iconButton} search-clear`}
                aria-label="Очистить поиск"
                onClick={() => {
                  input.current?.focus();
                  select("");
                }}
              >
                <X size={18} />
              </button>
            ) : (
              <kbd
                className={[
                  "search-shortcut shrink-0 rounded-small border border-border",
                  "px-2 py-1 [font-family:inherit] text-caption text-muted-readable",
                  "laptop:hidden",
                ].join(" ")}
                aria-hidden="true"
              >
                ⌘ / Ctrl K
              </kbd>
            )}
            <button
              className={buttonClass("primary", "min-w-26 phone:min-w-0")}
              type="submit"
            >
              Найти
            </button>
          </form>
        </Popover.Anchor>
        <Popover.Portal>
          <Popover.Content
            className={`offer-search-popover ${styles.offerSearchPopover}`}
            side="bottom"
            align="start"
            sideOffset={8}
            collisionPadding={16}
            onOpenAutoFocus={(event) => event.preventDefault()}
            onCloseAutoFocus={(event) => event.preventDefault()}
            onInteractOutside={(event) => {
              if (
                event.target instanceof Node &&
                anchor.current?.contains(event.target)
              )
                event.preventDefault();
            }}
            aria-label="Подсказки поиска"
          >
            <Command.List
              className={`command-results ${styles.commandResults}`}
              label="Подсказки поиска"
            >
              <Command.Item
                value="search-query"
                onSelect={() => select(value.trim())}
                className={`command-search-all text-label ${styles.commandSearchAll}`}
              >
                <Search
                  size={18}
                  aria-hidden="true"
                />
                <span>
                  {normalized
                    ? `Искать «${value.trim()}»`
                    : hasFilters
                      ? "Показать предложения с этими фильтрами"
                      : "Показать все предложения"}
                </span>
                <ArrowUpLeft
                  size={16}
                  aria-hidden="true"
                />
              </Command.Item>
              {!normalized && history.length > 0 && (
                <Command.Group heading="Недавние запросы">
                  {history.map((query) => (
                    <Command.Item
                      key={query}
                      value={`history-${query}`}
                      onSelect={() => select(query)}
                      className={`command-recent ${styles.commandRecent}`}
                    >
                      <History
                        size={18}
                        aria-hidden="true"
                      />
                      <span>{query}</span>
                      <ArrowUpLeft
                        size={16}
                        aria-hidden="true"
                      />
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              {response?.status && (
                <p
                  role="status"
                  className="p-3 text-label text-muted-readable"
                >
                  {response.status}
                </p>
              )}
              {response && !response.status && !suggestions.length && (
                <p
                  role="status"
                  className="command-no-matches px-3 py-4 text-label text-muted-readable"
                >
                  {hasFilters
                    ? "С этими фильтрами подсказок нет. Попробуйте другое название или измените фильтры."
                    : "Подсказок нет. Попробуйте название блюда, заведения или района."}
                </p>
              )}
              {suggestions.length > 0 && (
                <Command.Group
                  heading={
                    hasFilters
                      ? "Подходят под ваши фильтры"
                      : normalized
                        ? "Блюда"
                        : "Можно попробовать"
                  }
                >
                  {suggestions.map((offer) => (
                    <Command.Item
                      key={offer.id}
                      value={`offer-${offer.id}`}
                      onSelect={() => select(offer.title)}
                      className={`command-offer ${styles.commandOffer}`}
                    >
                      <Image
                        {...offerImageProps(offer.image)}
                        alt=""
                        width={48}
                        height={48}
                      />
                      <span>
                        <strong>{offer.title}</strong>
                        <small>{offer.venue}</small>
                      </span>
                      <b>{formatPrice(offer.price)}</b>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              {venues.length > 0 && (
                <Command.Group heading="Заведения">
                  {venues.map((venue) => (
                    <Command.Item
                      key={venue}
                      value={`venue-${venue}`}
                      onSelect={() => select(venue)}
                      className={`command-venue text-label ${styles.commandVenue}`}
                    >
                      <Store
                        size={18}
                        aria-hidden="true"
                      />
                      <span>{venue}</span>
                      <ArrowUpLeft
                        size={16}
                        aria-hidden="true"
                      />
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
            </Command.List>
            {!normalized && history.length > 0 && (
              <div
                className={[
                  "search-history-actions flex shrink-0 flex-wrap items-center",
                  "justify-between gap-2 border-t border-border",
                  "px-4 py-1 text-caption text-muted-readable",
                  styles.searchHistoryActions,
                ].join(" ")}
              >
                <span>Только в этом браузере</span>
                <button
                  type="button"
                  className={textLink}
                  onKeyDown={(event) => event.stopPropagation()}
                  onClick={() => {
                    input.current?.focus();
                    clear();
                    setOpen(true);
                  }}
                >
                  Очистить историю
                </button>
              </div>
            )}
            <div
              className={[
                "command-footer flex shrink-0 justify-between gap-4",
                "border-t border-border",
                "px-5 py-3 text-caption text-muted-readable",
                "phone:hidden",
              ].join(" ")}
            >
              <span>Поиск по блюду, заведению или адресу</span>
              <span>↑ ↓ · Enter · Esc</span>
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </Command>
  );
}
