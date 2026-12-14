import { Check, MoreHorizontal, ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { ActionButton } from "@/components/forms/action-button";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getMealPlan } from "@/data/meal-plans";
import { getOwnPreferences } from "@/data/plan";
import { getToday } from "@/data/profile";
import { getShoppingListForWeek, type ShoppingItem } from "@/data/shopping";
import { AISLE_ORDER, shoppingTotal } from "@/domain/shopping";
import { NutritionTabs } from "@/features/nutrition/nutrition-tabs";
import { mealPlanUrl, shoppingUrl } from "@/features/nutrition/urls";
import {
  addManualItemAction,
  deleteShoppingItemAction,
  generateShoppingListAction,
  setPriceAction,
  toggleCheckedAction,
  toggleOwnedAction,
} from "@/features/shopping/actions";
import { ManualItemForm } from "@/features/shopping/manual-item-form";
import { PriceForm } from "@/features/shopping/price-form";
import { addDays, isIsoDate, startOfIsoWeek } from "@/lib/dates";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Shopping");
  return { title: t("title") };
}

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function ShoppingPage({ searchParams }: PageProps<"/nutrition/shopping">) {
  const params = await searchParams;
  const today = await getToday();
  const requested = one(params.week);
  const week = startOfIsoWeek(isIsoDate(requested) ? requested : today);

  const [plan, current, preferences, t, tCommon, format] = await Promise.all([
    getMealPlan(week),
    getShoppingListForWeek(week),
    getOwnPreferences(),
    getTranslations("Shopping"),
    getTranslations("Common"),
    getFormatter(),
  ]);
  const weekLabel = format.dateTime(new Date(`${week}T12:00:00Z`), {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  const euros = (value: number) => format.number(value, { style: "currency", currency: "EUR" });
  const quantity = (grams: number | null) =>
    grams === null
      ? ""
      : grams >= 1000
        ? `${format.number(grams / 1000, { maximumFractionDigits: 2 })} ${tCommon("kg")}`
        : `${format.number(grams)} ${tCommon("grams")}`;

  const navigation = (
    <div className="mb-5 flex items-center justify-between gap-2">
      <Button asChild variant="ghost" size="icon">
        <Link href={shoppingUrl(addDays(week, -7))} aria-label={t("previousWeek")}>
          <ChevronLeft aria-hidden="true" />
        </Link>
      </Button>
      <p className="text-lg font-semibold">{t("weekOf", { date: weekLabel })}</p>
      <Button asChild variant="ghost" size="icon">
        <Link href={shoppingUrl(addDays(week, 7))} aria-label={t("nextWeek")}>
          <ChevronRight aria-hidden="true" />
        </Link>
      </Button>
    </div>
  );

  const header = (
    <>
      <NutritionTabs current="shopping" />
      {navigation}
    </>
  );

  if (!plan) {
    return (
      <>
        {header}
        <Card>
          <CardHeader className="mb-4">
            <CardTitle>{t("noPlan.title")}</CardTitle>
            <CardDescription>{t("noPlan.lead")}</CardDescription>
          </CardHeader>
          <Button asChild>
            <Link href={mealPlanUrl(week)}>{t("noPlan.action")}</Link>
          </Button>
        </Card>
      </>
    );
  }

  if (!current) {
    return (
      <>
        {header}
        <Card>
          <CardHeader className="mb-4">
            <CardTitle>{t("generate.title")}</CardTitle>
            <CardDescription>{t("generate.lead")}</CardDescription>
          </CardHeader>
          <ActionButton
            action={generateShoppingListAction.bind(null, week)}
            pendingLabel={t("generating")}
            size="lg"
          >
            {t("generate.action")}
          </ActionButton>
        </Card>
      </>
    );
  }

  const { items } = current;
  const totals = shoppingTotal(
    items.map((item) => ({
      estimatedPriceEur: item.estimated_price_eur,
      alreadyOwned: item.already_owned,
    })),
  );
  const budget = preferences?.weekly_food_budget_eur ?? null;
  const remaining = items.filter((item) => !item.is_checked && !item.already_owned).length;
  const groups = [
    ...AISLE_ORDER.map((aisle) => ({
      key: aisle,
      items: items.filter((item) => !item.added_manually && (item.aisle ?? "other") === aisle),
    })),
    { key: "manual" as const, items: items.filter((item) => item.added_manually) },
  ].filter((group) => group.items.length > 0);

  return (
    <>
      {header}

      <p className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-condensed text-2xl font-extrabold">
          {t("summary.items", { count: remaining })}
        </span>
        {totals.priced > 0 ? (
          <span className="text-sm text-muted-foreground tabular-nums">
            {t("summary.estimated", { value: euros(totals.totalEur) })}
            {budget !== null
              ? ` · ${
                  totals.totalEur > budget
                    ? t("summary.over", { value: euros(totals.totalEur - budget) })
                    : t("summary.under", { value: euros(budget - totals.totalEur) })
                }`
              : ""}
          </span>
        ) : null}
      </p>

      <div className="flex flex-col gap-3">
        {groups.map((group) => (
          <section
            key={group.key}
            aria-labelledby={`aisle-${group.key}`}
            className="overflow-hidden rounded-card bg-surface"
          >
            <h2
              id={`aisle-${group.key}`}
              className="px-4 pt-3 pb-1.5 text-base font-bold text-kitchen"
            >
              {t(`aisle.${group.key}`)}
            </h2>
            <ul className="border-t border-border">
              {group.items.map((item) => (
                <ShoppingRow key={item.id} item={item} quantity={quantity(item.quantity_g)} />
              ))}
            </ul>
          </section>
        ))}

        <details className="rounded-card bg-surface">
          <summary className="cursor-pointer px-4 py-3.5 font-semibold">
            {t("manual.title")}
          </summary>
          <div className="px-4 pb-4">
            <ManualItemForm action={addManualItemAction.bind(null, week)} />
          </div>
        </details>

        <div className="flex flex-col gap-2">
          <ActionButton
            action={generateShoppingListAction.bind(null, week)}
            pendingLabel={t("generating")}
            variant="secondary"
            formClassName="self-start"
          >
            {t("regenerate")}
          </ActionButton>
          <p className="text-sm text-muted-foreground">{t("regenerateHint")}</p>
        </div>
      </div>
    </>
  );
}

async function ShoppingRow({ item, quantity }: { item: ShoppingItem; quantity: string }) {
  const [t, tCommon] = await Promise.all([getTranslations("Shopping"), getTranslations("Common")]);
  const price =
    item.estimated_price_eur === null ? "" : String(item.estimated_price_eur).replace(".", ",");
  return (
    <li
      className={cn(
        "border-t border-border px-3 py-1.5 first:border-t-0",
        item.already_owned && "opacity-60",
      )}
    >
      <div className="flex items-center gap-2">
        <ActionButton
          action={toggleCheckedAction.bind(null, item.id, !item.is_checked)}
          pendingLabel=""
          variant="ghost"
          size="icon"
          aria-label={
            item.is_checked ? t("uncheck", { name: item.name }) : t("check", { name: item.name })
          }
          aria-pressed={item.is_checked}
          className="shrink-0"
        >
          <span
            aria-hidden="true"
            className={cn(
              "flex size-6 items-center justify-center rounded-full border-2",
              item.is_checked
                ? "border-kitchen bg-kitchen text-primary-foreground"
                : "border-border-strong",
            )}
          >
            {item.is_checked ? <Check className="size-4" strokeWidth={3} /> : null}
          </span>
        </ActionButton>
        <div className="min-w-0 flex-1">
          <p
            className={cn(
              "leading-snug font-medium",
              item.is_checked && "text-muted-foreground line-through",
            )}
          >
            {item.name}
          </p>
          <p className="text-sm text-muted-foreground tabular-nums">
            {quantity}
            {price ? ` · ${price} €` : ""}
            {item.already_owned ? ` · ${t("owned")}` : ""}
          </p>
        </div>
        <details className="group relative shrink-0">
          <summary
            aria-label={t("itemOptions", { name: item.name })}
            className="flex size-11 cursor-pointer list-none items-center justify-center rounded-control text-muted-foreground hover:bg-surface-muted [&::-webkit-details-marker]:hidden"
          >
            <MoreHorizontal aria-hidden="true" className="size-5" />
          </summary>
          <div className="absolute right-0 z-10 mt-1 flex w-64 flex-col gap-2 rounded-card border border-border bg-surface p-3 shadow-lg">
            <PriceForm
              id={item.id}
              initial={price}
              label={t("priceLabel", { name: item.name })}
              action={setPriceAction.bind(null, item.id)}
            />
            <ActionButton
              action={toggleOwnedAction.bind(null, item.id, !item.already_owned)}
              pendingLabel={tCommon("saving")}
              variant="ghost"
              size="sm"
              className="justify-start"
            >
              {item.already_owned ? t("notOwned") : t("markOwned")}
            </ActionButton>
            {item.added_manually ? (
              <ActionButton
                action={deleteShoppingItemAction.bind(null, item.id)}
                pendingLabel={tCommon("deleting")}
                variant="ghost"
                size="sm"
                className="justify-start text-destructive"
              >
                <Trash2 aria-hidden="true" />
                {tCommon("removeItem", { item: item.name })}
              </ActionButton>
            ) : null}
          </div>
        </details>
      </div>
    </li>
  );
}
