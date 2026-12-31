"use client";

import { Check, ChevronRight, MoreHorizontal } from "lucide-react";
import { ContextMenu, DropdownMenu } from "radix-ui";
import type { ComponentType, ReactNode } from "react";

export type MenuEntry =
  | "separator"
  | {
      label: ReactNode;
      icon?: ComponentType<{ className?: string }>;
      checked?: boolean;
      danger?: boolean;
      onSelect?: () => void;
      items?: MenuEntry[];
    };

type Kit = typeof ContextMenu | typeof DropdownMenu;

function Entries({ entries, kit }: { entries: MenuEntry[]; kit: Kit }) {
  // Os dois menus do Radix têm as mesmas peças; o cast só unifica os tipos.
  const K = kit as typeof ContextMenu;
  return entries.map((entry, i) => {
    if (entry === "separator") return <K.Separator key={i} className="my-1 h-px bg-black/15" />;
    const Icon = entry.icon;
    const content = (
      <>
        <span className="flex w-4 shrink-0 justify-center">
          {entry.checked ? <Check className="size-4" /> : Icon ? <Icon className="size-4 opacity-75" /> : null}
        </span>
        <span className="min-w-0 flex-1 truncate">{entry.label}</span>
      </>
    );
    if (entry.items) {
      return (
        <K.Sub key={i}>
          <K.SubTrigger className="menu-item">
            {content}
            <ChevronRight className="size-4 opacity-60" />
          </K.SubTrigger>
          <K.Portal>
            <K.SubContent className="menu max-w-64" collisionPadding={8}>
              <Entries entries={entry.items} kit={kit} />
            </K.SubContent>
          </K.Portal>
        </K.Sub>
      );
    }
    const className = `menu-item ${entry.danger ? "text-[#b3261e]" : ""}`;
    return entry.checked === undefined ? (
      <K.Item key={i} className={className} onSelect={entry.onSelect}>
        {content}
      </K.Item>
    ) : (
      <K.CheckboxItem key={i} className={className} checked={entry.checked} onSelect={entry.onSelect}>
        {content}
      </K.CheckboxItem>
    );
  });
}

/** Área que abre o menu com o botão direito (ou toque longo no celular). */
export function ContextArea({ entries, children }: { entries: MenuEntry[]; children: ReactNode }) {
  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger asChild>{children}</ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content className="menu max-w-72" collisionPadding={8}>
          <Entries entries={entries} kit={ContextMenu} />
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}

/** As mesmas opções atrás de um botão, para teclado e toque. */
export function MenuButton({
  entries,
  label,
  className,
  children,
}: {
  entries: MenuEntry[];
  label: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger aria-label={label} className={className}>
        {children ?? <MoreHorizontal className="size-4" />}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="menu max-w-72" align="end" sideOffset={4} collisionPadding={8}>
          <Entries entries={entries} kit={DropdownMenu} />
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
