"use client";

import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { Select as S } from "radix-ui";
import { type ReactNode, useState } from "react";

export type Option = { value: string; label: string; icon?: ReactNode };
export type OptionGroup = { label?: string; options: Option[] };

// O Radix reserva o valor vazio, que aqui quer dizer "nenhum".
const EMPTY = "-";

/** Lista de escolha com a cara do site. Com `name`, o valor vai junto no formulário. */
export function Select({
  groups,
  value,
  defaultValue = "",
  onChange,
  onOpen,
  name,
  id,
  label,
  placeholder,
  note,
  disabled,
  className = "",
}: {
  groups: OptionGroup[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  onOpen?: () => void;
  name?: string;
  id?: string;
  label?: string;
  placeholder?: string;
  /** Aviso no fim da lista. */
  note?: ReactNode;
  disabled?: boolean;
  className?: string;
}) {
  const [own, setOwn] = useState(defaultValue);
  const current = value ?? own;
  const chosen = groups.flatMap((g) => g.options).find((o) => o.value === current);
  return (
    <>
      {name && <input type="hidden" name={name} value={current} />}
      <S.Root
        value={current || EMPTY}
        disabled={disabled}
        onOpenChange={(open) => open && onOpen?.()}
        onValueChange={(v) => {
          const next = v === EMPTY ? "" : v;
          setOwn(next);
          onChange?.(next);
        }}
      >
        <S.Trigger id={id} aria-label={label} className={`field flex items-center gap-2 text-left hover:brightness-110 disabled:opacity-60 data-[state=open]:border-blue light:hover:brightness-100 ${className}`}>
          {chosen?.icon && <span aria-hidden className="flex shrink-0">{chosen.icon}</span>}
          <span className={`min-w-0 flex-1 truncate ${current ? "" : "text-mute"}`}><S.Value>{chosen?.label ?? placeholder}</S.Value></span>
          <ChevronDown aria-hidden className="size-4 shrink-0 text-mute" />
        </S.Trigger>
        <S.Portal>
          <S.Content
            position="popper"
            sideOffset={4}
            collisionPadding={8}
            className="dialog z-50 max-h-[min(22rem,var(--radix-select-content-available-height))] min-w-[max(var(--radix-select-trigger-width),11rem)] overflow-hidden rounded-md border border-line bg-panel text-[15px] text-text shadow-[0_8px_30px_rgb(0_0_0/0.45)] light:shadow-[0_8px_30px_rgb(20_40_60/0.2)]"
          >
            <S.ScrollUpButton className="flex justify-center py-0.5 text-mute"><ChevronUp className="size-4" /></S.ScrollUpButton>
            <S.Viewport className="p-1">
              {groups.map((group, i) => (
                <S.Group key={group.label ?? i} className={i ? "mt-1 border-t border-line pt-1" : ""}>
                  {group.label && <S.Label className="px-2 pt-1.5 pb-1 text-sm text-mute">{group.label}</S.Label>}
                  {group.options.map((o) => (
                    <S.Item
                      key={o.value}
                      value={o.value || EMPTY}
                      className="flex cursor-pointer items-center gap-2.5 rounded-[3px] py-1.5 pr-2 pl-2 outline-none select-none data-[highlighted]:bg-raised data-[highlighted]:text-ink data-[state=checked]:font-semibold data-[state=checked]:text-ink"
                    >
                      {o.icon && <span aria-hidden className="flex shrink-0">{o.icon}</span>}
                      <span className="min-w-0 flex-1 truncate"><S.ItemText>{o.label}</S.ItemText></span>
                      <span className="flex w-4 shrink-0"><S.ItemIndicator><Check className="size-4 text-green" /></S.ItemIndicator></span>
                    </S.Item>
                  ))}
                </S.Group>
              ))}
              {note && <p role="status" className="px-2 py-1.5 text-sm text-mute">{note}</p>}
            </S.Viewport>
            <S.ScrollDownButton className="flex justify-center py-0.5 text-mute"><ChevronDown className="size-4" /></S.ScrollDownButton>
          </S.Content>
        </S.Portal>
      </S.Root>
    </>
  );
}
