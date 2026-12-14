import { APP_NAME } from "@/config/app";
import { cn } from "@/lib/utils";

/** Symbole : un trait qui s'élève, comme l'accent du nom. */
function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8", className)}>
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <path
        d="M9 21.5 23 10.5"
        fill="none"
        strokeWidth="4.25"
        strokeLinecap="round"
        className="stroke-primary-foreground"
      />
    </svg>
  );
}

function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark className={compact ? "size-7" : undefined} />
      <span
        className={cn(
          "font-condensed font-extrabold tracking-tight",
          compact ? "text-lg" : "text-xl",
        )}
      >
        {APP_NAME}
      </span>
    </span>
  );
}

export { Logo, LogoMark };
