"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { UnitInput } from "@/components/ui/unit-input";
import { Button } from "@/components/ui/button";
import { saveWeightAction } from "@/features/tracking/actions";

/** Pesée du jour en un geste : le poids, puis OK. */
export function QuickWeigh({ today }: { today: string }) {
  const t = useTranslations("Today.weight");
  const [value, setValue] = useState("");
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!value.trim()) return;
        startTransition(async () => {
          const result = await saveWeightAction({ date: today, weightKg: value, note: "" });
          setError(!result.ok);
          if (result.ok) setValue("");
        });
      }}
    >
      <label htmlFor="quick-weight" className="sr-only">
        {t("inputLabel")}
      </label>
      <UnitInput
        id="quick-weight"
        unit="kg"
        placeholder={t("placeholder")}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        aria-invalid={error}
        className="w-36"
      />
      <Button type="submit" variant="secondary" disabled={pending || !value.trim()}>
        <Check aria-hidden="true" />
        {pending ? t("saving") : t("save")}
      </Button>
      {error ? (
        <span role="alert" className="text-sm font-medium text-destructive">
          {t("error")}
        </span>
      ) : null}
    </form>
  );
}
