"use client";

import { useRef, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowRight, X } from "lucide-react";
import { buttonClass, iconButton } from "@/components/ui/actions";
import overlay from "./ui/Overlay.module.css";
import styles from "./HomeExperience.module.css";

export default function BusinessDialog({ children }: { children: ReactNode }) {
  const returnFocus = useRef<HTMLElement | null>(null);

  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>{children}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={`filter-overlay ${overlay.filterOverlay}`} />
        <Dialog.Content
          className={`business-dialog ${styles.businessDialog}`}
          onCloseAutoFocus={(event) => {
            if (!returnFocus.current) return;
            event.preventDefault();
            returnFocus.current.focus();
            returnFocus.current = null;
          }}
        >
          <Dialog.Close
            className={`dialog-close ${styles.dialogClose} ${iconButton}`}
            aria-label="Закрыть окно"
          >
            <X size={20} />
          </Dialog.Close>
          <Dialog.Title>Подключение заведений</Dialog.Title>
          <Dialog.Description>
            Сейчас мы не принимаем заявки на подключение. Оставлять контактные
            данные не нужно.
          </Dialog.Description>
          <Dialog.Close asChild>
            <a
              href="#how-title"
              className={buttonClass()}
              onClick={() => {
                returnFocus.current = document.getElementById("how-title");
              }}
            >
              Как работает DamTap <ArrowRight size={16} />
            </a>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
