"use client";

import { ArrowUpDown } from "lucide-react";
import { useTranslations } from "next-intl";

/**
 * Liste « Position » : sur iPhone, une roue native ; choisir une place y
 * envoie l'exercice directement (1 = premier), quelle que soit la distance.
 */
export function PositionSelect({
  name,
  index,
  names,
  onChange,
  disabled = false,
}: {
  /** Exercice à déplacer. */
  name: string;
  /** Sa place actuelle (0 = premier). */
  index: number;
  /** Les exercices dans l'ordre actuel. */
  names: readonly string[];
  onChange: (position: number) => void;
  disabled?: boolean;
}) {
  const t = useTranslations("Training");
  if (names.length < 2 || index < 0) return null;
  return (
    <label className="relative inline-flex h-9 items-center gap-1.5 rounded-control border border-border-strong bg-surface px-2.5 text-sm font-semibold focus-within:ring-2 focus-within:ring-ring">
      <ArrowUpDown aria-hidden="true" className="size-4 text-muted-foreground" />
      <span aria-hidden="true">
        {t("position.short", { position: index + 1, count: names.length })}
      </span>
      <select
        aria-label={t("position.label", { name })}
        value={index + 1}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        {names.map((other, position) => (
          <option key={position} value={position + 1}>
            {position === index
              ? t("position.current", { position: position + 1, name: other })
              : position === 0
                ? t("position.first", { name: other })
                : position === names.length - 1
                  ? t("position.last", { name: other })
                  : t("position.option", { position: position + 1, name: other })}
          </option>
        ))}
      </select>
    </label>
  );
}
