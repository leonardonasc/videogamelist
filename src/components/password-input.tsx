"use client";

import { Eye, EyeOff } from "lucide-react";
import { type ComponentProps, useState } from "react";

/** Campo de senha com botão para mostrar ou ocultar o que foi digitado. */
export function PasswordInput(props: Omit<ComponentProps<"input">, "type" | "className">) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  const label = visible ? "Ocultar senha" : "Mostrar senha";
  return (
    <div className="relative">
      <input {...props} type={visible ? "text" : "password"} autoCapitalize="none" spellCheck={false} className="field pr-11" />
      <button
        type="button"
        aria-label={label}
        title={label}
        onClick={() => setVisible(!visible)}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-mute hover:text-ink"
      >
        <Icon className="size-[18px]" />
      </button>
    </div>
  );
}
