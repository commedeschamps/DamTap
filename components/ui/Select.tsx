"use client";

import { choiceRow, inputField } from "./fields";
import styles from "./Selection.module.css";
import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { useState, type ReactNode } from "react";

export type Option<Value extends string> = {
  value: Value;
  label: string;
  description?: string;
  disabled?: boolean;
};

type Props<Value extends string> = {
  value?: Value;
  defaultValue?: Value;
  onValueChange?: (value: Value) => void;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  options: readonly Option<Value>[];
  label: string;
  triggerLabel?: string;
  id?: string;
  icon?: ReactNode;
  className?: string;
};
const encode = (value: string) => ":" + value;

export default function SelectField<Value extends string>({
  value,
  onValueChange,
  name,
  defaultValue,
  required,
  disabled,
  invalid,
  describedBy,
  options,
  label,
  triggerLabel,
  id,
  icon,
  className = "",
}: Props<Value>) {
  const [local, setLocal] = useState(defaultValue);
  const current = value ?? local;
  const selected = options.find((option) => option.value === current);
  return (
    <Select.Root
      value={selected ? encode(selected.value) : ""}
      required={required}
      disabled={disabled}
      onValueChange={(next) => {
        const option = options.find((option) => encode(option.value) === next);
        if (option) {
          setLocal(option.value);
          onValueChange?.(option.value);
        }
      }}
    >
      {name && (
        <input
          type="hidden"
          name={name}
          value={current ?? ""}
          disabled={disabled}
        />
      )}
      <Select.Trigger
        id={id}
        className={`select-trigger ${styles.selectTrigger} ${inputField} data-[state=open]:border-primary ${className}`}
        aria-label={triggerLabel ?? label}
        aria-invalid={invalid}
        aria-describedby={describedBy}
      >
        {icon && (
          <span
            className="select-leading-icon inline-flex shrink-0 text-primary"
            aria-hidden="true"
          >
            {icon}
          </span>
        )}
        <span className="select-value min-w-0 flex-1 truncate">
          <Select.Value>{selected?.label ?? label}</Select.Value>
        </span>
        <Select.Icon className={`select-chevron ${styles.selectChevron}`}>
          <ChevronDown
            size={16}
            aria-hidden="true"
          />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          className={`select-popover ${styles.selectPopover}`}
          position="popper"
          sideOffset={6}
          collisionPadding={12}
        >
          <Select.ScrollUpButton className="select-scroll flex h-7 items-center justify-center bg-white text-primary">
            <ChevronUp
              size={16}
              aria-hidden="true"
            />
          </Select.ScrollUpButton>
          <Select.Viewport className="select-viewport p-2">
            <Select.Group>
              <Select.Label className="select-group-label px-3 py-2.5 text-caption font-medium text-muted-readable">
                {label}
              </Select.Label>
              {options.length === 0 && (
                <p className="px-3 py-2 text-label text-muted-readable">
                  Нет доступных вариантов
                </p>
              )}
              {options.map((option) => (
                <Select.Item
                  key={option.value}
                  value={encode(option.value)}
                  disabled={option.disabled}
                  className={
                    choiceRow +
                    " select-option relative justify-between outline-none select-none"
                  }
                  textValue={option.label}
                >
                  <span className="select-option-copy grid min-w-0 gap-1 text-label leading-(--leading-ui) font-semibold wrap-anywhere">
                    <Select.ItemText>{option.label}</Select.ItemText>
                    {option.description && (
                      <small className="text-caption leading-(--leading-meta) font-normal text-muted-readable">
                        {option.description}
                      </small>
                    )}
                  </span>
                  <Select.ItemIndicator className="select-check inline-flex shrink-0 text-primary">
                    <Check
                      size={16}
                      aria-hidden="true"
                    />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.Group>
          </Select.Viewport>
          <Select.ScrollDownButton className="select-scroll flex h-7 items-center justify-center bg-white text-primary">
            <ChevronDown
              size={16}
              aria-hidden="true"
            />
          </Select.ScrollDownButton>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
