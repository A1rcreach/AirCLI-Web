import type { HTMLAttributes, ReactNode } from "react";
import { clsx } from "clsx";

interface CardProps extends HTMLAttributes<HTMLElement> {
  /** 可交互卡片：悬停抬升、边框变亮 */
  interactive?: boolean;
  as?: "section" | "article" | "div";
}

export function Card({ interactive, as: Tag = "section", className, ...rest }: CardProps) {
  return (
    <Tag
      className={clsx(
        "flex min-h-0 flex-col rounded-lg border border-(--card-border) bg-(--card-bg) bg-(image:--card-sheen) shadow-(--card-shadow) backdrop-blur-(--surface-blur)",
        interactive && "transition-[border-color,transform,box-shadow] duration-normal ease-out hover:-translate-y-px hover:border-line hover:shadow-floating",
        className,
      )}
      {...rest}
    />
  );
}

export function CardHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex items-start justify-between gap-3 px-4 pt-4">
      <div className="min-w-0">
        <h3 className="type-title truncate text-fg">{title}</h3>
        {description ? <p className="mt-0.5 text-xs text-fg-tertiary">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function CardBody({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx("min-h-0 flex-1 px-4 py-3", className)} {...rest} />;
}

export function CardFooter({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <footer className={clsx("flex items-center justify-end gap-2 border-t border-line-subtle px-4 py-2.5", className)} {...rest} />;
}
