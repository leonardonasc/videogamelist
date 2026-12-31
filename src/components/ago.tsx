"use client";

import { useState } from "react";

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31_536_000],
  ["month", 2_592_000],
  ["week", 604_800],
  ["day", 86_400],
  ["hour", 3600],
  ["minute", 60],
];
const format = new Intl.RelativeTimeFormat("pt-BR", { numeric: "auto", style: "short" });

export function Ago({ date }: { date: Date }) {
  const [now] = useState(() => Date.now());
  const seconds = Math.max(0, (now - date.getTime()) / 1000);
  const unit = UNITS.find(([, size]) => seconds >= size);
  return (
    <time dateTime={date.toISOString()} suppressHydrationWarning className="text-sm whitespace-nowrap text-mute">
      {unit ? format.format(-Math.floor(seconds / unit[1]), unit[0]) : "agora"}
    </time>
  );
}
