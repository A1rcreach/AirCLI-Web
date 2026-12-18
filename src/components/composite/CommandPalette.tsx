import { Dialog as D } from "radix-ui";
import { Search, CornerDownLeft } from "lucide-react";
import { useId, useMemo, useState, type KeyboardEvent } from "react";
import { clsx } from "clsx";
import * as m from "motion/react-m";
import { SPRING_SNAPPY } from "../../motion";
import { Kbd } from "../base/Kbd";
import { filterCommands, type Command } from "./command-filter";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  commands: readonly Command[];
  title: string;
  placeholder: string;
  emptyText: string;
}

/** 命令面板：Ctrl/⌘+K 打开；上下键选择，回车执行，Esc 关闭。listbox 语义，读屏可用。 */
export function CommandPalette({ open, onOpenChange, commands, title, placeholder, emptyText }: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();
  const results = useMemo(() => filterCommands(commands, query), [commands, query]);
  const current = Math.min(active, Math.max(results.length - 1, 0));

  const close = () => {
    onOpenChange(false);
    setQuery("");
    setActive(0);
  };
  const run = (command: Command | undefined) => {
    if (!command || command.disabledReason) return;
    close();
    command.run();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((current + 1) % Math.max(results.length, 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((current - 1 + results.length) % Math.max(results.length, 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      run(results[current]);
    }
  };

  return (
    <D.Root open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-(--z-overlay) bg-scrim animate-overlay-in" />
        <D.Content className="fixed inset-x-0 top-0 z-(--z-overlay) flex max-h-[min(92dvh,640px)] w-full flex-col overflow-hidden rounded-b-2xl border border-line border-t-0 material-glass shadow-overlay outline-none animate-sheet-up pt-[env(safe-area-inset-top)] narrow:inset-x-auto narrow:left-1/2 narrow:top-[14vh] narrow:max-h-[min(480px,70dvh)] narrow:w-[min(600px,calc(100vw-32px))] narrow:-translate-x-1/2 narrow:rounded-xl narrow:border narrow:pt-0 narrow:animate-pop-in">
          <D.Title className="sr-only">{title}</D.Title>
          <D.Description className="sr-only">{placeholder}</D.Description>
          <div className="flex h-12 shrink-0 items-center gap-3 border-b border-line-subtle px-4">
            <Search aria-hidden className="size-4 text-fg-tertiary" />
            <input
              autoFocus
              role="combobox"
              aria-expanded
              aria-controls={listId}
              aria-activedescendant={results[current] ? `${listId}-${results[current].id}` : undefined}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
              placeholder={placeholder}
              className="h-full flex-1 bg-transparent text-md focus-visible:shadow-none text-fg outline-none placeholder:text-fg-tertiary"
            />
            <Kbd>Esc</Kbd>
          </div>
          <ul id={listId} role="listbox" aria-label={title} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
            {results.length === 0 ? <li className="px-3 py-8 text-center text-sm text-fg-tertiary">{emptyText}</li> : null}
            {results.map((command, index) => {
              const header = command.group !== results[index - 1]?.group ? command.group : null;
              return (
                <li key={command.id} role="presentation">
                  {header ? <p className="type-overline px-3 pb-1 pt-2">{header}</p> : null}
                  <div
                    id={`${listId}-${command.id}`}
                    role="option"
                    aria-selected={index === current}
                    aria-disabled={command.disabledReason ? true : undefined}
                    aria-description={command.disabledReason}
                    onMouseMove={() => setActive(index)}
                    onClick={() => run(command)}
                    className={clsx(
                      "relative flex h-9 cursor-default items-center gap-3 rounded-md px-3 text-sm transition-colors duration-instant",
                      index === current ? "text-fg" : "text-fg-secondary",
                      command.disabledReason && "text-fg-disabled",
                    )}
                  >
                    {index === current ? (
                      <m.span
                        layoutId={`cmd-active-${listId}`}
                        transition={SPRING_SNAPPY}
                        aria-hidden
                        className="pointer-events-none absolute inset-0 rounded-md bg-selected shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]"
                      />
                    ) : null}
                    <span className="relative z-1 flex-1 truncate">{command.label}</span>
                    {command.disabledReason && index === current ? (
                      <span className="relative z-1 max-w-[60%] truncate text-xs text-fg-tertiary">{command.disabledReason}</span>
                    ) : null}
                    {index === current && !command.disabledReason ? (
                      <CornerDownLeft aria-hidden className="relative z-1 size-3.5 text-accent-fg" />
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
