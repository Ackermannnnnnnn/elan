import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { SegmentedLinks } from "@/components/ui/segmented-links";
import { ROUTES } from "@/config/routes";

/** Dans l'ordre d'usage : le menu de la semaine, les courses, les recettes, puis le journal. */
const TABS = [
  { key: "plan", href: ROUTES.mealPlan },
  { key: "shopping", href: ROUTES.shopping },
  { key: "recipes", href: ROUTES.recipes },
  { key: "diary", href: ROUTES.nutrition },
  { key: "foods", href: ROUTES.foods },
] as const;

export type NutritionTab = (typeof TABS)[number]["key"];

/** En-tête de l'onglet Cuisine : titre, action éventuelle, rubriques. */
export async function NutritionTabs({
  current,
  action,
}: {
  current: NutritionTab;
  action?: ReactNode;
}) {
  const t = await getTranslations("Nutrition.tabs");
  const tNav = await getTranslations("Nav");
  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h1 className="font-condensed text-[2rem] leading-tight font-extrabold">
          {tNav("nutrition")}
        </h1>
        {action}
      </div>
      <SegmentedLinks
        label={t("label")}
        className="-mx-4 mb-5 overflow-x-auto px-4 sm:mx-0 sm:px-0"
        items={TABS.map((tab) => ({
          href: tab.href,
          label: t(tab.key),
          current: tab.key === current,
        }))}
      />
    </>
  );
}
