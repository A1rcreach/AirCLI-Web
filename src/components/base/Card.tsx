import { createElement, type HTMLAttributes, type ReactNode } from "react";
import { clsx } from "clsx";
import { useThemeSkin } from "../../theme/theme-context";

interface CardProps extends HTMLAttributes<HTMLElement> {
  /** 可交互卡片：悬停抬升、边框变亮 */
  interactive?: boolean;
  as?: "section" | "article" | "div";
}

export function Card({ interactive = false, as: Tag = "section", className, ...rest }: CardProps) {
  const cardSkin = useThemeSkin("card");
  const defaultClassName = clsx(
    "flex min-h-0 flex-col overflow-hidden rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) bg-(image:--card-sheen) shadow-(--card-shadow) backdrop-blur-(--surface-blur)",
    interactive && "transition-[border-color,transform,box-shadow] duration-normal ease-out hover:-translate-y-0.5 hover:border-(--card-border-hover) hover:shadow-(--card-shadow-hover)",
    className,
  );

  if (cardSkin) {
    return createElement(cardSkin, {
      ...rest,
      surface: "panel",
      part: "card",
      as: Tag,
      interactive,
      defaultClassName,
      "data-surface": "panel",
      "data-part": "card",
    });
  }

  return <Tag data-surface="panel" data-part="card" className={defaultClassName} {...rest} />;
}

/** 卡片头：一条带微光的头带，与正文用发丝线分开；标题用区块字级，比页面标题低一档。 */
export function CardHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex items-start justify-between gap-3 border-b border-line-subtle bg-(image:--card-head-bg) px-4 py-3">
      <div className="min-w-0">
        <h3 className="type-section truncate text-fg">{title}</h3>
        {description ? <p className="mt-0.5 text-xs text-fg-tertiary">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function CardBody({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx("min-h-0 flex-1 px-4 py-4", className)} {...rest} />;
}

export function CardFooter({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <footer className={clsx("flex items-center justify-end gap-2 border-t border-line-subtle bg-(--table-head-bg) px-4 py-2.5", className)} {...rest} />;
}
