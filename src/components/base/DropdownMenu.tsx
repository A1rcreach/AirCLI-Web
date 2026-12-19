import { DropdownMenu as DM } from "radix-ui";
import { Check } from "lucide-react";
import { createElement, forwardRef, useId, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { clsx } from "clsx";
import { useThemeSkin } from "../../theme/theme-context";

export const DropdownMenu = DM.Root;
export const DropdownMenuTrigger = DM.Trigger;
export const DropdownMenuGroup = DM.Group;

export interface DropdownMenuContentProps extends ComponentPropsWithoutRef<typeof DM.Content> {
  align?: "start" | "center" | "end";
  sideOffset?: number;
}

/**
 * 主题感知下拉菜单浮层：复用 --overlay-bg / --overlay-border / --overlay-shadow / --surface-blur，
 * 自动适配全部主题并支持 Tier C OverlaySkin 覆盖视觉壳，零新增外部依赖。
 */
export const DropdownMenuContent = forwardRef<HTMLDivElement, DropdownMenuContentProps>(function DropdownMenuContent(
  { align = "end", sideOffset = 6, collisionPadding = 12, className, children, ...rest },
  ref,
) {
  const overlaySkin = useThemeSkin("overlay");
  const defaultClassName = clsx(
    "z-(--z-popover) min-w-52 max-w-80 origin-(--radix-dropdown-menu-content-transform-origin) overflow-hidden rounded-lg border border-(--overlay-border) bg-(--overlay-bg) p-1 shadow-(--overlay-shadow) backdrop-blur-(--surface-blur) outline-none animate-pop-in",
    className,
  );

  if (overlaySkin) {
    return (
      <DM.Portal>
        <DM.Content
          ref={ref}
          asChild
          align={align}
          sideOffset={sideOffset}
          collisionPadding={collisionPadding}
          {...rest}
        >
          {createElement(
            overlaySkin,
            {
              surface: "overlay",
              part: "dropdown-menu",
              defaultClassName,
              "data-surface": "overlay",
              "data-part": "dropdown-menu",
            },
            children,
          )}
        </DM.Content>
      </DM.Portal>
    );
  }

  return (
    <DM.Portal>
      <DM.Content
        ref={ref}
        data-surface="overlay"
        data-part="dropdown-menu"
        align={align}
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        className={defaultClassName}
        {...rest}
      >
        {children}
      </DM.Content>
    </DM.Portal>
  );
});

export interface DropdownMenuLabelProps extends ComponentPropsWithoutRef<typeof DM.Label> {
  tone?: "default" | "danger";
}

export function DropdownMenuLabel({ tone = "default", className, ...rest }: DropdownMenuLabelProps) {
  return (
    <DM.Label
      className={clsx(
        "select-none px-2.5 pb-1 pt-1.5 text-2xs font-medium tracking-wide",
        tone === "danger" ? "text-state-danger/85" : "text-fg-tertiary",
        className,
      )}
      {...rest}
    />
  );
}

export function DropdownMenuSeparator({ className, ...rest }: ComponentPropsWithoutRef<typeof DM.Separator>) {
  return <DM.Separator className={clsx("my-1 h-px bg-line-subtle", className)} {...rest} />;
}

export interface DropdownMenuItemProps extends Omit<ComponentPropsWithoutRef<typeof DM.Item>, "disabled"> {
  icon?: ReactNode;
  shortcut?: string;
  tone?: "default" | "danger";
  /**
   * 不可用原因（权限不足或当前业务状态不允许）：
   * 遵循“没权限或不能做要说清原因、不静默隐藏”，菜单项仍可聚焦并直接展示原因副标题，点击不执行。
   */
  unavailableReason?: string;
  description?: ReactNode;
}

export const DropdownMenuItem = forwardRef<HTMLDivElement, DropdownMenuItemProps>(function DropdownMenuItem(
  { icon, shortcut, tone = "default", unavailableReason, description, className, children, onSelect, ...rest },
  ref,
) {
  const reasonId = useId();
  const blocked = Boolean(unavailableReason);
  const handleSelect = (event: Event) => {
    if (blocked) {
      event.preventDefault();
      return;
    }
    onSelect?.(event);
  };
  return (
    <DM.Item
      ref={ref}
      aria-disabled={blocked || undefined}
      aria-describedby={blocked ? reasonId : rest["aria-describedby"]}
      data-unavailable={blocked ? "true" : undefined}
      data-tone={tone}
      data-sound={blocked ? "off" : tone === "danger" ? "warning" : "tap"}
      onSelect={handleSelect}
      className={clsx(
        "relative flex min-h-8.5 cursor-default select-none items-start gap-2.5 rounded-md px-2.5 py-1.5 text-sm outline-none transition-colors duration-instant",
        blocked
          ? "cursor-not-allowed text-fg-disabled data-[highlighted]:bg-hover/40"
          : tone === "danger"
            ? "text-state-danger data-[highlighted]:bg-state-danger-soft data-[highlighted]:text-state-danger"
            : "text-fg data-[highlighted]:bg-hover data-[highlighted]:text-fg",
        className,
      )}
      {...rest}
    >
      {icon ? (
        <span
          aria-hidden
          className={clsx(
            "mt-0.5 inline-flex shrink-0 items-center",
            blocked ? "text-fg-disabled" : tone === "danger" ? "text-state-danger" : "text-fg-tertiary",
          )}
        >
          {icon}
        </span>
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center justify-between gap-3">
          <span className="truncate leading-5">{children}</span>
          {shortcut ? (
            <kbd className="shrink-0 rounded-xs border border-line-subtle bg-inset px-1.5 py-0.5 font-mono text-2xs leading-none text-fg-tertiary">
              {shortcut}
            </kbd>
          ) : null}
        </span>
        {blocked ? (
          <span id={reasonId} className="text-2xs leading-snug text-fg-tertiary">
            {unavailableReason}
          </span>
        ) : description ? (
          <span className="text-2xs leading-snug text-fg-tertiary">{description}</span>
        ) : null}
      </span>
    </DM.Item>
  );
});

export interface DropdownMenuCheckboxItemProps extends ComponentPropsWithoutRef<typeof DM.CheckboxItem> {
  shortcut?: string;
}

export const DropdownMenuCheckboxItem = forwardRef<HTMLDivElement, DropdownMenuCheckboxItemProps>(function DropdownMenuCheckboxItem(
  { shortcut, className, children, ...rest },
  ref,
) {
  return (
    <DM.CheckboxItem
      ref={ref}
      data-sound="toggle"
      className={clsx(
        "relative flex min-h-8.5 cursor-default select-none items-center gap-2 rounded-md py-1.5 pl-7 pr-2.5 text-sm text-fg outline-none transition-colors duration-instant data-[disabled]:text-fg-disabled data-[highlighted]:bg-hover",
        className,
      )}
      {...rest}
    >
      <span className="absolute left-2 inline-flex size-4 items-center justify-center">
        <DM.ItemIndicator>
          <Check aria-hidden className="size-3.5 text-accent-fg" />
        </DM.ItemIndicator>
      </span>
      <span className="flex-1 truncate leading-5">{children}</span>
      {shortcut ? (
        <kbd className="shrink-0 rounded-xs border border-line-subtle bg-inset px-1.5 py-0.5 font-mono text-2xs leading-none text-fg-tertiary">
          {shortcut}
        </kbd>
      ) : null}
    </DM.CheckboxItem>
  );
});
