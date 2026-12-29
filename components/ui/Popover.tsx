"use client";

import * as Primitive from "@radix-ui/react-popover";
import type { ComponentProps } from "react";
import styles from "./Selection.module.css";

export const Root = Primitive.Root;
export const Trigger = Primitive.Trigger;
export const Anchor = Primitive.Anchor;
export const Close = Primitive.Close;

export function Content({
  className = "",
  ...props
}: ComponentProps<typeof Primitive.Content>) {
  return (
    <Primitive.Portal>
      <Primitive.Content
        align="start"
        sideOffset={6}
        collisionPadding={12}
        {...props}
        className={styles.popup + " " + className}
      />
    </Primitive.Portal>
  );
}
