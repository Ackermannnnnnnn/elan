"use client";

import { useTranslations } from "next-intl";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";

/** `bodyweight` : la série se note sans charge (case « Lesté » décochée). */
const LoadMode = createContext<{ bodyweight: boolean }>({ bodyweight: false });

export const useLoadMode = () => useContext(LoadMode);

const storageKey = (exerciseId: string) => `elan:leste:${exerciseId}`;

/**
 * Exercice au poids du corps (dips, tractions…) : une case « Lesté ».
 * Décochée, pas de champ de charge ; cochée, on note les kg ajoutés.
 * Le choix est retenu sur l'appareil pour cet exercice.
 */
export function BodyweightLoad({
  exerciseId,
  name,
  defaultWeighted,
  children,
}: {
  exerciseId: string;
  name: string;
  defaultWeighted: boolean;
  children: ReactNode;
}) {
  const t = useTranslations("Training.session");
  const [weighted, setWeighted] = useState(defaultWeighted);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(storageKey(exerciseId));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- préférence lue après l'hydratation
      if (saved !== null) setWeighted(saved === "1");
    } catch {
      // Stockage indisponible (navigation privée) : on garde la valeur par défaut.
    }
  }, [exerciseId]);

  const change = (next: boolean) => {
    setWeighted(next);
    try {
      window.localStorage.setItem(storageKey(exerciseId), next ? "1" : "0");
    } catch {
      // sans conséquence
    }
  };

  return (
    <LoadMode.Provider value={{ bodyweight: !weighted }}>
      <label className="mb-1 inline-flex min-h-11 cursor-pointer items-center gap-2.5 px-1 text-[0.9375rem] font-medium">
        <input
          type="checkbox"
          checked={weighted}
          onChange={(event) => change(event.target.checked)}
          className="size-5 accent-primary"
          aria-label={t("weightedLabel", { name })}
        />
        {t("weighted")}
        <span className="text-sm text-muted-foreground">
          {weighted ? t("weightedHint") : t("bodyweightHint")}
        </span>
      </label>
      {children}
    </LoadMode.Provider>
  );
}

/** Titre de la colonne de charge (« Charge », « kg ajoutés » ou « Poids du corps »). */
export function LoadColumnLabel({ fallback }: { fallback: string }) {
  const t = useTranslations("Training.session");
  const { bodyweight } = useLoadMode();
  return <span>{bodyweight ? t("bodyweightColumn") : fallback}</span>;
}
