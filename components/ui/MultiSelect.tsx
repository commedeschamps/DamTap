"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Checkbox } from "./Choice";
import { SearchBox } from "./Combobox";
import * as Popover from "./Popover";
import type { Option } from "./Select";
import { choiceRow, inputField } from "./fields";

export default function MultiSelect<Value extends string>({
  label,
  options,
  values,
  onChange,
  name,
  disabled,
  invalid,
}: {
  label: string;
  options: readonly Option<Value>[];
  values: readonly Value[];
  onChange: (values: Value[]) => void;
  name?: string;
  disabled?: boolean;
  invalid?: boolean;
}) {
  const [query, setQuery] = useState("");
  const visible = options.filter((option) =>
    option.label
      .toLocaleLowerCase("ru")
      .includes(query.trim().toLocaleLowerCase("ru")),
  );
  const summary = options
    .filter(({ value }) => values.includes(value))
    .map(({ label }) => label)
    .join(", ");
  return (
    <Popover.Root
      onOpenChange={(open) => {
        if (!open) setQuery("");
      }}
    >
      {name &&
        values.map((value) => (
          <input
            key={value}
            type="hidden"
            name={name}
            value={value}
            disabled={disabled}
          />
        ))}
      <Popover.Trigger
        type="button"
        aria-label={label}
        aria-invalid={invalid}
        disabled={disabled}
        className={inputField + " flex w-full items-center gap-2 text-left"}
      >
        <span className="min-w-0 flex-1 truncate">{summary || label}</span>
        <ChevronDown
          size={16}
          aria-hidden
          className="shrink-0 text-primary"
        />
      </Popover.Trigger>
      <Popover.Content
        aria-label={label}
        className="w-(--radix-popover-trigger-width) min-w-48 p-2"
      >
        <SearchBox
          value={query}
          onChange={setQuery}
        />
        <fieldset className="mt-1 max-h-60 overflow-y-auto">
          <legend className="sr-only">{label}</legend>
          {visible.length === 0 && (
            <p
              role="status"
              className="px-3 py-4 text-label text-muted-readable"
            >
              Совпадений нет
            </p>
          )}
          {visible.map(({ value, label, disabled }) => (
            <label
              key={value}
              className={
                choiceRow +
                " justify-start has-checked:bg-surface-subtle has-disabled:opacity-50"
              }
            >
              <Checkbox
                checked={values.includes(value)}
                disabled={disabled}
                onChange={(event) =>
                  onChange(
                    event.target.checked
                      ? [...values, value]
                      : values.filter((item) => item !== value),
                  )
                }
              />
              {label}
            </label>
          ))}
        </fieldset>
      </Popover.Content>
    </Popover.Root>
  );
}
