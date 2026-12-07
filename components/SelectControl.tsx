"use client";

import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import type { ReactNode } from "react";

type Option<Value extends string> = { value: Value; label: string; description?: string };
type Props<Value extends string> = {
  value: Value;
  onValueChange: (value: Value) => void;
  options: readonly Option<Value>[];
  label: string;
  triggerLabel?: string;
  id?: string;
  icon?: ReactNode;
  className?: string;
};
const emptyValue = "__damtap_all__";

export default function SelectControl<Value extends string>({ value, onValueChange, options, label, triggerLabel, id, icon, className = "" }: Props<Value>) {
  const selected = options.find(option => option.value === value);
  return <Select.Root value={value || emptyValue} onValueChange={next => { const option = options.find(option => (option.value || emptyValue) === next); if (option) onValueChange(option.value); }}>
    <Select.Trigger id={id} className={`select-trigger ${className}`} aria-label={triggerLabel ?? label}>
      {icon && <span className="select-leading-icon" aria-hidden="true">{icon}</span>}
      <span className="select-value"><Select.Value>{selected?.label ?? label}</Select.Value></span>
      <Select.Icon className="select-chevron"><ChevronDown size={16} aria-hidden="true" /></Select.Icon>
    </Select.Trigger>
    <Select.Portal><Select.Content className="select-popover" position="popper" sideOffset={6} collisionPadding={12}>
      <Select.ScrollUpButton className="select-scroll"><ChevronUp size={16} aria-hidden="true" /></Select.ScrollUpButton>
      <Select.Viewport className="select-viewport"><Select.Group><Select.Label className="select-group-label">{label}</Select.Label>
        {options.map(option => <Select.Item key={option.value} value={option.value || emptyValue} className="select-option" textValue={option.label}>
          <span className="select-option-copy"><Select.ItemText>{option.label}</Select.ItemText>{option.description && <small>{option.description}</small>}</span>
          <Select.ItemIndicator className="select-check"><Check size={16} aria-hidden="true" /></Select.ItemIndicator>
        </Select.Item>)}
      </Select.Group></Select.Viewport>
      <Select.ScrollDownButton className="select-scroll"><ChevronDown size={16} aria-hidden="true" /></Select.ScrollDownButton>
    </Select.Content></Select.Portal>
  </Select.Root>;
}
