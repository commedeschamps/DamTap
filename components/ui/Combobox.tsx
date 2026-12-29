"use client";

import { Command } from "cmdk";
import { Check, ChevronDown, Search } from "lucide-react";
import { useState, type ComponentProps } from "react";
import * as Popover from "./Popover";
import { choiceRow, inputField } from "./fields";
import type { Option } from "./Select";

type Props = Pick<
  ComponentProps<"input">,
  "name" | "defaultValue" | "required" | "maxLength" | "disabled"
> & {
  label: string;
  options: readonly Option<string>[];
};

export function SearchBox({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative min-w-0">
      <Search
        aria-hidden
        size={16}
        className="pointer-events-none absolute top-3.5 left-3 text-muted-readable"
      />
      <input
        className={inputField + " w-full pl-9"}
        aria-label="Поиск по списку"
        placeholder="Поиск по списку"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

export default function Combobox({ options, label, ...props }: Props) {
  const [value, setValue] = useState(String(props.defaultValue ?? ""));
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root
      open={open}
      onOpenChange={setOpen}
    >
      <Popover.Anchor asChild>
        <div className="relative min-w-0">
          <input
            {...props}
            defaultValue={undefined}
            aria-label={label}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            className={inputField + " w-full pr-12"}
          />
          <Popover.Trigger
            type="button"
            aria-label={"Выбрать из списка: " + label}
            disabled={props.disabled}
            className="absolute inset-y-0 right-0 grid w-control place-items-center rounded-small text-primary"
          >
            <ChevronDown
              size={16}
              aria-hidden
            />
          </Popover.Trigger>
        </div>
      </Popover.Anchor>
      <Popover.Content
        aria-label={label}
        className="w-(--radix-popover-trigger-width) min-w-56 p-2"
      >
        <Command label={label}>
          <Command.Input
            aria-label="Поиск по списку"
            placeholder="Поиск по списку"
            className={inputField + " w-full"}
          />
          <Command.List className="mt-1 max-h-60 overflow-y-auto overscroll-contain">
            <Command.Empty className="px-3 py-4 text-label text-muted-readable">
              Совпадений нет
            </Command.Empty>
            {options.map((option) => (
              <Command.Item
                key={option.value}
                value={option.value}
                keywords={[option.label]}
                className={choiceRow + " justify-between"}
                disabled={option.disabled}
                onSelect={() => {
                  setValue(option.value);
                  setOpen(false);
                }}
              >
                <span>{option.label}</span>
                {value === option.value && (
                  <Check
                    size={16}
                    aria-hidden
                    className="shrink-0 text-primary"
                  />
                )}
              </Command.Item>
            ))}
          </Command.List>
        </Command>
      </Popover.Content>
    </Popover.Root>
  );
}
