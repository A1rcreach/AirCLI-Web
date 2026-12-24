import { Dialog as D } from "radix-ui";
import { Search, CornerDownLeft } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { clsx } from "clsx";
import * as m from "motion/react-m";
import { SPRING_POPOVER, SPRING_SNAPPY } from "../../motion";
import { Kbd } from "../base/Kbd";
import { filterCommands } from "./command-filter";
import type { Command } from "../../primitive/command-bus";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  commands: readonly Command[];
  title: string;
  placeholder: string;
  /** 窄屏（< narrow 断点）使用的精简占位文案，避免完整文案被截断 */
  placeholderNarrow: string;
  emptyText: string;
}

/** 动作级命令面板：Ctrl/⌘+K 打开；上下键选择，回车执行，Esc 关闭。listbox 语义，读屏可用。 */
export function CommandPalette({ open, onOpenChange, commands, title, placeholder, placeholderNarrow, emptyText }: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();
  const listRef = useRef<HTMLUListElement>(null);
  const results = useMemo(() => filterCommands(commands, query), [commands, query]);
  const current = Math.min(active, Math.max(results.length - 1, 0));

  useEffect(() => {
    if (!open) return;
    const item = results[current];
    if (!item || !listRef.current) return;
    const el = listRef.current.querySelector<HTMLElement>(`[id="${CSS.escape(`${listId}-${item.id}`)}"]`);
    el?.scrollIntoView?.({ block: "nearest" });
  }, [open, current, results, listId]);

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
        <D.Overlay className="material-scrim fixed inset-0 z-(--z-overlay) animate-overlay-in" />
        <D.Content asChild>
          <m.div
            data-surface="overlay"
            initial={{ opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={SPRING_POPOVER}
            className="fixed inset-x-0 top-0 z-(--z-overlay) flex max-h-[min(92dvh,640px)] w-full flex-col overflow-hidden rounded-b-2xl border border-transparent border-t-0 material-overlay outline-none pt-[env(safe-area-inset-top)] narrow:inset-x-auto narrow:left-1/2 narrow:top-[12vh] narrow:max-h-[min(540px,74dvh)] narrow:w-[min(640px,calc(100vw-32px))] narrow:-translate-x-1/2 narrow:rounded-xl narrow:border narrow:pt-0"
          >
            <D.Title className="sr-only">{title}</D.Title>
            <D.Description className="sr-only">{placeholder}</D.Description>
            <div className="flex h-12 shrink-0 items-center gap-3 border-b border-line-subtle px-4">
              <Search aria-hidden className="size-4 text-fg-tertiary" />
              <div className="relative h-full min-w-0 flex-1">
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
                placeholder={placeholderNarrow}
                aria-placeholder={placeholder}
                className="peer h-full w-full min-w-0 bg-transparent text-md text-fg outline-none placeholder:text-fg-tertiary narrow:placeholder:text-transparent focus-visible:shadow-none"
              />
              {/* 宽屏完整占位文案：原生 placeholder 只能有一份，宽屏改由这层装饰文字呈现；窄屏隐藏并用原生精简占位 */}
              {query === "" ? (
              <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 hidden max-w-full items-center truncate text-md text-fg-tertiary narrow:flex">
                {placeholder}
              </span>
              ) : null}
              </div>
              <Kbd>Esc</Kbd>
            </div>
            <ul ref={listRef} id={listId} role="listbox" aria-label={title} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
              {results.length === 0 ? <li className="px-3 py-8 text-center text-sm text-fg-tertiary">{emptyText}</li> : null}
              {results.map((command, index) => {
                const header = command.group !== results[index - 1]?.group ? command.group : null;
                return (
                  <li key={command.id} role="presentation">
                    {header ? <p className="type-overline px-3 pb-1 pt-2.5 text-fg-tertiary opacity-80">{header}</p> : null}
                    <div
                      id={`${listId}-${command.id}`}
                      role="option"
                      aria-selected={index === current}
                      aria-disabled={command.disabledReason ? true : undefined}
                      aria-description={command.disabledReason}
                      data-sound="switch"
                      onMouseMove={() => setActive(index)}
                      onClick={() => run(command)}
                      className={clsx(
                        "relative flex h-9 cursor-default items-center gap-2.5 rounded-md px-3 text-sm transition-colors duration-instant",
                        index === current ? "text-fg" : "text-fg-secondary",
                        command.disabledReason && "text-fg-disabled",
                      )}
                    >
                      {index === current ? (
                        <m.span
                          layoutId={`cmd-active-${listId}`}
                          transition={SPRING_SNAPPY}
                          aria-hidden
                          className="pointer-events-none absolute inset-0 rounded-md bg-(image:--overlay-active-bg) shadow-(--overlay-active-shadow)"
                        />
                      ) : null}
                      <span className="relative z-1 min-w-0 truncate">{command.label}</span>
                      {command.subtitle ? (
                        <span className="relative z-1 min-w-0 flex-1 truncate font-mono text-xs text-fg-tertiary">
                          {command.subtitle}
                        </span>
                      ) : (
                        <span className="flex-1" />
                      )}
                      {command.badge ? (
                        <span className="relative z-1 shrink-0 rounded-full bg-hover px-1.5 py-0.5 font-mono text-2xs leading-none text-fg-tertiary">
                          {command.badge}
                        </span>
                      ) : null}
                      {command.disabledReason && index === current ? (
                        <span className="relative z-1 max-w-[45%] truncate text-xs text-fg-tertiary">{command.disabledReason}</span>
                      ) : null}
                      {index === current && !command.disabledReason ? (
                        <CornerDownLeft aria-hidden className="relative z-1 size-3.5 shrink-0 text-accent-fg" />
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </m.div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
