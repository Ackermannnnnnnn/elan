import type { ReactNode } from "react";

/** En-tête de page : un titre, une phrase d'intention, éventuellement une action. */
export function PageHeader({
  title,
  lead,
  action,
}: {
  title: string;
  lead?: string;
  action?: ReactNode;
}) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3 lg:mb-8">
      <div className="min-w-0">
        <h1 className="font-condensed text-[2rem] leading-[1.05] font-extrabold lg:text-[2.5rem]">
          {title}
        </h1>
        {lead ? (
          <p className="mt-1 max-w-[60ch] text-[0.9375rem] text-muted-foreground">{lead}</p>
        ) : null}
      </div>
      {action}
    </header>
  );
}

export function PageSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <div className="h-10 w-56 animate-pulse rounded-control bg-surface-muted" />
      <div className="h-5 w-80 max-w-full animate-pulse rounded-control bg-surface-muted" />
      <div className="mt-6 h-48 animate-pulse rounded-card bg-surface-muted" />
      <div className="h-32 animate-pulse rounded-card bg-surface-muted" />
    </div>
  );
}
