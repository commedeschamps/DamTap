"use client";

import { numberTiming } from "@/lib/motion";
import NumberFlow from "@number-flow/react";

export default function AnimatedNumber({
  value,
  suffix = "",
}: {
  value: number;
  suffix?: string;
}) {
  return (
    <span className="animated-number inline-flex items-baseline whitespace-nowrap tabular-nums">
      <span className="sr-only">
        {value.toLocaleString("ru-RU")}
        {suffix}
      </span>
      <NumberFlow
        value={value}
        suffix={suffix}
        locales="ru-RU"
        format={{ maximumFractionDigits: 0 }}
        transformTiming={numberTiming}
        spinTiming={numberTiming}
        respectMotionPreference
        aria-hidden="true"
      />
    </span>
  );
}
