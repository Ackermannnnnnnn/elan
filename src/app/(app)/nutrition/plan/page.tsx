import { Check, ChevronLeft, ChevronRight, RefreshCw, X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { ActionButton } from "@/components/forms/action-button";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ROUTES } from "@/config/routes";
import { getMealPlan, getPlannerContext, toPlannerRecipe } from "@/data/meal-plans";
import { getTargetsOn } from "@/data/plan";
import { getToday } from "@/data/profile";
import { DAY_TOLERANCE, exclusionReason, MEAL_SLOTS, summarizeDays } from "@/domain/meal-planner";
import {
  generatePlanAction,
  logPlanItemAction,
  removePlanItemAction,
  swapPlanItemAction,
} from "@/features/meal-plan/actions";
import { DeletePlanButton } from "@/features/meal-plan/delete-plan-button";
import { NutritionTabs } from "@/features/nutrition/nutrition-tabs";
import { mealPlanUrl, recipeUrl } from "@/features/nutrition/urls";
import { addDays, diffDays, isIsoDate, startOfIsoWeek } from "@/lib/dates";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("MealPlan");
  return { title: t("title") };
}

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function MealPlanPage({ searchParams }: PageProps<"/nutrition/plan">) {
  const params = await searchParams;
  const today = await getToday();
  const requested = one(params.week);
  const week = startOfIsoWeek(isIsoDate(requested) ? requested : today);

  const [planned, context, targets, t, tOptions, tCommon, format] = await Promise.all([
    getMealPlan(week),
    getPlannerContext(),
    getTargetsOn(week),
    getTranslations("MealPlan"),
    getTranslations("Options"),
    getTranslations("Common"),
    getFormatter(),
  ]);
  const number = (value: number) => format.number(Math.round(value));
  const dayLabel = (date: string) =>
    format.dateTime(new Date(`${date}T12:00:00Z`), {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    });
  const weekLabel = format.dateTime(new Date(`${week}T12:00:00Z`), {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });

  const plannerRecipes = context.recipes.map(toPlannerRecipe);
  const eligible = plannerRecipes.filter(
    (recipe) => exclusionReason(recipe, context.constraints) === null,
  );
  const excludedCount = plannerRecipes.length - eligible.length;

  const navigation = (
    <div className="mb-2 flex items-center justify-between gap-2">
      <Button asChild variant="ghost" size="icon">
        <Link href={mealPlanUrl(addDays(week, -7))} aria-label={t("previousWeek")}>
          <ChevronLeft aria-hidden="true" />
        </Link>
      </Button>
      <p className="font-semibold">{t("weekOf", { date: weekLabel })}</p>
      <Button asChild variant="ghost" size="icon">
        <Link href={mealPlanUrl(addDays(week, 7))} aria-label={t("nextWeek")}>
          <ChevronRight aria-hidden="true" />
        </Link>
      </Button>
    </div>
  );

  if (!planned) {
    return (
      <>
        <NutritionTabs current="plan" />
        {navigation}
        <Card>
          <CardHeader className="mb-4">
            <CardTitle>{t("empty.title")}</CardTitle>
            <CardDescription>{t("empty.lead")}</CardDescription>
          </CardHeader>
          <ul className="mb-5 flex list-disc flex-col gap-1 pl-5 text-[0.9375rem]">
            <li>
              {targets
                ? t("empty.targets", {
                    kcal: number(targets.target_kcal),
                    protein: number(targets.protein_g),
                  })
                : t("empty.noTargets")}
            </li>
            <li>{t("empty.recipes", { count: eligible.length })}</li>
            {excludedCount > 0 ? <li>{t("empty.excluded", { count: excludedCount })}</li> : null}
          </ul>
          {eligible.length === 0 ? (
            <Button asChild>
              <Link href={ROUTES.recipes}>{t("empty.goRecipes")}</Link>
            </Button>
          ) : (
            <ActionButton
              action={generatePlanAction.bind(null, week)}
              pendingLabel={t("generating")}
              size="lg"
            >
              {t("generate")}
            </ActionButton>
          )}
        </Card>
        <p className="mt-5 text-sm text-muted-foreground">{t("noAi")}</p>
      </>
    );
  }

  const { plan, items } = planned;
  const targetKcal = plan.target_kcal ?? targets?.target_kcal ?? 0;
  const targetProtein = plan.target_protein_g ?? targets?.protein_g ?? 0;
  const days = summarizeDays(
    items.map((item) => ({
      dayIndex: item.day_index,
      kcal: item.kcal ?? 0,
      proteinG: item.protein_g ?? 0,
      carbsG: item.carbs_g ?? 0,
      fatG: item.fat_g ?? 0,
    })),
  );
  const missingSlots = MEAL_SLOTS.filter((slot) => !items.some((item) => item.meal_slot === slot));

  // Un jour à la fois : aujourd'hui par défaut (semaine en cours), sinon lundi.
  const todayIndex = week === startOfIsoWeek(today) ? diffDays(week, today) : 0;
  const requestedDay = Number(one(params.jour));
  const selected =
    Number.isInteger(requestedDay) && requestedDay >= 0 && requestedDay <= 6
      ? requestedDay
      : todayIndex;
  const dayHref = (index: number) =>
    `${mealPlanUrl(week)}${mealPlanUrl(week).includes("?") ? "&" : "?"}jour=${index}`;
  const day = days.find((candidate) => candidate.dayIndex === selected);
  const date = addDays(week, selected);
  const dayItems = items
    .filter((item) => item.day_index === selected)
    .sort(
      (x, y) => MEAL_SLOTS.indexOf(x.meal_slot as never) - MEAL_SLOTS.indexOf(y.meal_slot as never),
    );
  const offTarget =
    day && targetKcal > 0 && Math.abs(day.kcal - targetKcal) > targetKcal * DAY_TOLERANCE;
  const lowProtein = day && targetProtein > 0 && day.proteinG < targetProtein * 0.8;

  return (
    <>
      <NutritionTabs current="plan" />
      {navigation}

      {/* Les 7 jours en une ligne : on choisit un jour, on voit ses repas. */}
      <nav aria-label={t("days")} className="mb-4 grid grid-cols-7 gap-1">
        {Array.from({ length: 7 }, (_, index) => {
          const dayDate = addDays(week, index);
          const current = index === selected;
          return (
            <Link
              key={index}
              href={dayHref(index)}
              scroll={false}
              aria-current={current ? "page" : undefined}
              aria-label={dayLabel(dayDate)}
              className={cn(
                "flex flex-col items-center rounded-control py-2 leading-tight",
                current
                  ? "bg-kitchen text-primary-foreground"
                  : "bg-surface hover:bg-surface-muted",
              )}
            >
              <span className="text-xs font-semibold">
                {format.dateTime(new Date(`${dayDate}T12:00:00Z`), {
                  weekday: "narrow",
                  timeZone: "UTC",
                })}
              </span>
              <span className="font-condensed text-lg font-extrabold tabular-nums">
                {format.dateTime(new Date(`${dayDate}T12:00:00Z`), {
                  day: "numeric",
                  timeZone: "UTC",
                })}
              </span>
              {dayDate === today ? (
                <span
                  aria-hidden="true"
                  className={cn("size-1.5 rounded-full", current ? "bg-white" : "bg-kitchen")}
                />
              ) : null}
            </Link>
          );
        })}
      </nav>

      {missingSlots.length > 0 ? (
        <Alert variant="info" className="mb-4">
          {t("missingSlots", {
            slots: missingSlots.map((slot) => tOptions(`mealCategory.${slot}`)).join(", "),
          })}
        </Alert>
      ) : null}

      <section aria-labelledby="day-title" className="rounded-card bg-surface">
        <header className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-4 pb-2">
          <h2 id="day-title" className="text-lg font-bold first-letter:uppercase">
            {dayLabel(date)}
          </h2>
          {day ? (
            <p className="text-sm tabular-nums">
              <span className="font-semibold">{t("dayKcal", { value: number(day.kcal) })}</span>
              <span className="text-muted-foreground">
                {" "}
                {t("dayProtein", { value: number(day.proteinG) })}
              </span>
            </p>
          ) : null}
        </header>
        {offTarget || lowProtein ? (
          <p className="px-4 pb-2 text-sm text-muted-foreground">
            {[
              offTarget ? t("offTarget", { target: number(targetKcal) }) : null,
              lowProtein ? t("lowProtein") : null,
            ]
              .filter(Boolean)
              .join(" ")}
          </p>
        ) : null}
        {dayItems.length === 0 ? (
          <p className="px-4 pb-4 text-muted-foreground">{t("dayEmpty")}</p>
        ) : (
          <ul>
            {dayItems.map((item) => {
              const alternatives = eligible.filter(
                (recipe) => recipe.slots.includes(item.meal_slot) && recipe.id !== item.recipe_id,
              );
              return (
                <li key={item.id} className="border-t border-border px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-kitchen">
                        {tOptions(`mealCategory.${item.meal_slot}`)}
                      </p>
                      {item.recipe_id ? (
                        <Link
                          href={recipeUrl(item.recipe_id)}
                          className="font-medium underline-offset-4 hover:underline"
                        >
                          {item.title}
                        </Link>
                      ) : (
                        <p className="font-medium">{item.title}</p>
                      )}
                      <p className="text-sm text-muted-foreground tabular-nums">
                        {t("itemMacros", {
                          kcal: number(item.kcal ?? 0),
                          protein: number(item.protein_g ?? 0),
                        })}
                        {item.servings !== 1 ? ` · ${t("portions", { count: item.servings })}` : ""}
                      </p>
                    </div>
                    {item.logged_at ? (
                      <span
                        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-kitchen-soft text-kitchen"
                        title={t("logged")}
                      >
                        <Check aria-hidden="true" className="size-5" strokeWidth={3} />
                        <span className="sr-only">{t("logged")}</span>
                      </span>
                    ) : date <= today ? (
                      <ActionButton
                        action={logPlanItemAction.bind(null, item.id)}
                        pendingLabel="…"
                        variant="secondary"
                        size="icon"
                        className="rounded-full"
                        aria-label={t("logNamed", { name: item.title })}
                        title={t("log")}
                      >
                        <Check aria-hidden="true" />
                      </ActionButton>
                    ) : null}
                  </div>
                  <details className="group mt-1">
                    <summary className="inline-flex h-8 cursor-pointer list-none items-center gap-1 rounded-control px-1 text-sm font-medium text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
                      <RefreshCw aria-hidden="true" className="size-3.5" />
                      {t("swap")}
                    </summary>
                    <ul className="mt-1 flex flex-col gap-1">
                      {alternatives.map((recipe) => (
                        <li key={recipe.id}>
                          <ActionButton
                            action={swapPlanItemAction.bind(null, item.id, recipe.id)}
                            pendingLabel={tCommon("saving")}
                            variant="ghost"
                            size="sm"
                            className="h-auto min-h-9 justify-start py-1.5 text-left whitespace-normal"
                          >
                            {t("swapTo", {
                              name: recipe.title,
                              kcal: number(recipe.perServing.kcal),
                            })}
                          </ActionButton>
                        </li>
                      ))}
                      <li>
                        <ActionButton
                          action={removePlanItemAction.bind(null, item.id)}
                          pendingLabel={tCommon("deleting")}
                          variant="ghost"
                          size="sm"
                          className="text-destructive"
                        >
                          <X aria-hidden="true" />
                          {t("removeShort")}
                        </ActionButton>
                      </li>
                    </ul>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="mt-6 flex flex-wrap gap-2">
        <ActionButton
          action={generatePlanAction.bind(null, week)}
          pendingLabel={t("generating")}
          variant="secondary"
          size="sm"
        >
          <RefreshCw aria-hidden="true" />
          {t("regenerate")}
        </ActionButton>
        <DeletePlanButton week={week} label={t("delete")} />
      </div>
      {targetKcal > 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          {t("targets", { kcal: number(targetKcal), protein: number(targetProtein) })}
        </p>
      ) : null}
    </>
  );
}
