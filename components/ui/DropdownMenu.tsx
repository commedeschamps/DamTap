"use client";

import type { ComponentProps } from "react";
import { Content as PopoverContent } from "./Popover";

export { Root, Trigger, Close } from "./Popover";

// Navigation menus keep link semantics and support both Tab and arrow keys.
export function Content(props: ComponentProps<typeof PopoverContent>) {
  return (
    <PopoverContent
      {...props}
      onKeyDown={(event) => {
        props.onKeyDown?.(event);
        if (event.defaultPrevented) return;
        const links = Array.from(
          event.currentTarget.querySelectorAll<HTMLAnchorElement>("a[href]"),
        );
        if (!links.length) return;

        const current = links.findIndex(
          (link) => link === document.activeElement,
        );
        const destinations = new Map([
          ["ArrowDown", (current + 1) % links.length],
          ["ArrowUp", current <= 0 ? links.length - 1 : current - 1],
          ["Home", 0],
          ["End", links.length - 1],
        ]);
        const next = destinations.get(event.key);
        if (next === undefined) return;
        event.preventDefault();
        links[next]?.focus();
      }}
    />
  );
}
