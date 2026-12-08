import type { ReactNode } from "react";

/** Frosted glass card: big title, optional round action button top-right. */
export function Card({
  title,
  action,
  children,
  className = "",
  id,
  as: Tag = "section",
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
  as?: "section" | "div" | "article";
}) {
  const headingId = id ? `${id}-title` : undefined;
  return (
    <Tag
      id={id}
      aria-labelledby={title ? headingId : undefined}
      className={`print-card relative min-w-0 rounded-card glass-card p-5 sm:p-7 ${className}`}
    >
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          {title && (
            <h2 id={headingId} className="min-w-0 flex-1 basis-56 text-title text-ink">
              {title}
            </h2>
          )}
          {action}
        </div>
      )}
      {children}
    </Tag>
  );
}
