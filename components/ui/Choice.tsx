import { Check } from "lucide-react";
import type { ComponentProps } from "react";
import { inputField } from "./fields";
import type { Option } from "./Select";

const indicator =
  "relative grid size-5 shrink-0 place-items-center border border-control-border bg-surface " +
  "text-surface has-checked:border-primary has-checked:bg-primary " +
  "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary-dark " +
  "has-disabled:opacity-50 has-aria-invalid:border-error";

export function Checkbox(props: Omit<ComponentProps<"input">, "type">) {
  return (
    <span className={indicator + " rounded-small"}>
      <input
        {...props}
        type="checkbox"
        className="peer absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
      />
      <Check
        aria-hidden
        size={14}
        className="pointer-events-none invisible peer-checked:visible"
      />
    </span>
  );
}

export function RadioGroup<Value extends string>({
  label,
  name,
  value,
  options,
  onValueChange,
}: {
  label: string;
  name: string;
  value: Value;
  options: readonly Option<Value>[];
  onValueChange: (value: Value) => void;
}) {
  return (
    <fieldset className="flex min-w-0 flex-wrap items-center gap-1">
      <legend className="sr-only">{label}</legend>
      {options.map((option) => (
        <label
          key={option.value}
          className={
            inputField +
            " relative grid min-w-control cursor-pointer place-items-center font-semibold has-checked:border-primary has-checked:bg-green-soft has-checked:text-primary-dark has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary-dark has-disabled:cursor-not-allowed has-disabled:bg-disabled"
          }
        >
          <input
            type="radio"
            name={name}
            value={option.value}
            disabled={option.disabled}
            checked={value === option.value}
            onChange={() => onValueChange(option.value)}
            className="cursor-inherit absolute inset-0 size-full opacity-0"
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  );
}
