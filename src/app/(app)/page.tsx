import { ChevronRight, Plus, ShoppingCart } from "lucide-react";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Meter } from "@/components/ui/meter";
import { ROUTES } from "@/config/routes";
import { getMealPlan } from "@/data/meal-plans";
import { listDiary } from "@/data/nutrition";
import { getTargetsOn } from "@/data/plan";
import { getToday } from "@/data/profile";
import { getShoppingListForWeek } from "@/data/shopping";
import { listWeights } from "@/data/tracking";
import { getActiveSession, getWeekSchedule } from "@/data/training";
import { MEAL_SLOTS } from "@/domain/meal-planner";
import { sumMacros } from "@/domain/nutrition";
import { movingAverage } from "@/domain/weight-trend";
import { QuickWeigh } from "@/features/today/quick-weigh";
import { Sparkline } from "@/features/today/sparkline";
import { TodaySession } from "@/features/today/today-session";
import { addDays, diffDays, startOfIsoWeek } from "@/lib/dates";
import { cn } from "@/lib/utils";

/** Un bloc de l'accueil : titre court, lien « tout voir », contenu. */
function Block({
  title,
  href,
  linkLabel,
  accent,
  children,
}: {
  title: string;
  href: string;
  linkLabel: string;
  accent: "weight" | "kitchen" | "neutral";
  children: ReactNode;
}) {
  return (
    <section className="rounded-card bg-surface p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <span
            aria-hidden="true"
            className={cn(
              "size-2.5 rounded-full",
              accent === "weight" && "bg-weight",
              accent === "kitchen" && "bg-kitchen",
              accent === "neutral" && "bg-border-strong",
            )}
          />
          {title}
        </h2>
        <Link
          href={href}
          className="-mr-2 inline-flex h-9 items-center gap-0.5 rounded-control px-2 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          {linkLabel}
          <ChevronRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
      {children}
    </section>
  );
}

export default async function TodayPage() {
  const today = await getToday();
  const weekStart = startOfIsoWeek(today);

  // Une seule vague de lectures, en parallèle.
  const [week, active, weights, plan, shopping, targets, entries, t, format] = await Promise.all([
    getWeekSchedule(weekStart, today),
    getActiveSession(),
    listWeights(addDays(today, -27)),
    getMealPlan(weekStart),
    getShoppingListForWeek(weekStart),
    getTargetsOn(today),
    listDiary(today),
    getTranslations("Today"),
    getFormatter(),
  ]);
  const tOptions = await getTranslations("Options");

  // Rien de prévu d'ici dimanche : on regarde la semaine suivante pour « prochaine séance ».
  const remainsThisWeek = week.days.some(
    (day) =>
      day.date > today &&
      day.entries.some((entry) => entry.kind === "recurring" || entry.kind === "planned"),
  );
  const nextWeek =
    !remainsThisWeek && week.workouts.length > 0
      ? await getWeekSchedule(addDays(weekStart, 7), today)
      : null;

  const number = (value: number, digits = 0) =>
    format.number(value, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const title = format
    .dateTime(new Date(`${today}T12:00:00Z`), {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    })
    .replace(/^./, (letter) => letter.toUpperCase());

  // Poids : dernière pesée et évolution de la moyenne sur 7 jours.
  const trend = movingAverage(
    weights.map((entry) => ({ date: entry.measured_on, weightKg: entry.weight_kg })),
  );
  const latest = weights.at(-1);
  const latestAverage = trend.at(-1);
  const weekAgo = trend.filter((point) => point.date <= addDays(today, -7)).at(-1);
  const change =
    latestAverage && weekAgo ? latestAverage.averageKg - weekAgo.averageKg : null;
  const weighedToday = latest?.measured_on === today;

  // Menu du jour (plan de la semaine) et courses restantes.
  const dayIndex = diffDays(weekStart, today);
  const menu = (plan?.items ?? [])
    .filter((item) => item.day_index === dayIndex)
    .sort((a, b) => MEAL_SLOTS.indexOf(a.meal_slot as never) - MEAL_SLOTS.indexOf(b.meal_slot as never));
  const toBuy = shopping?.items.filter((item) => !item.is_checked && !item.already_owned).length ?? 0;

  const eaten = sumMacros(
    entries.map((entry) => ({
      kcal: entry.kcal,
      proteinG: entry.protein_g,
      carbsG: entry.carbs_g,
      fatG: entry.fat_g,
      fiberG: entry.fiber_g,
    })),
  );

  return (
    <>
      <h1 className="mb-4 font-condensed text-[2rem] leading-tight font-extrabold">{title}</h1>

      <div className="flex flex-col gap-3">
        <TodaySession week={week} nextWeek={nextWeek} active={active} today={today} />

        <Block
          title={t("weight.title")}
          href={ROUTES.progress}
          linkLabel={t("weight.details")}
          accent="weight"
        >
          {latest ? (
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="font-condensed text-[2.75rem] leading-none font-extrabold text-weight">
                  {number(latest.weight_kg, 1)}
                  <span className="ml-1 text-xl font-bold">kg</span>
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {change === null
                    ? weighedToday
                      ? t("weight.today")
                      : t("weight.last", {
                          date: format.dateTime(new Date(`${latest.measured_on}T12:00:00Z`), {
                            day: "numeric",
                            month: "short",
                            timeZone: "UTC",
                          }),
                        })
                    : Math.abs(change) < 0.05
                      ? t("weight.stable")
                      : t("weight.change", {
                          sign: change > 0 ? "+" : "−",
                          value: number(Math.abs(change), 1),
                        })}
                </p>
              </div>
              <Sparkline
                values={trend.slice(-21).map((point) => point.averageKg)}
                className="h-10 w-32 shrink-0"
              />
            </div>
          ) : (
            <p className="text-muted-foreground">{t("weight.none")}</p>
          )}
          {weighedToday ? null : (
            <div className="mt-4">
              <QuickWeigh today={today} />
            </div>
          )}
        </Block>

        <Block
          title={t("menu.title")}
          href={ROUTES.mealPlan}
          linkLabel={t("menu.week")}
          accent="kitchen"
        >
          {menu.length > 0 ? (
            <ul className="divide-y divide-border">
              {menu.map((item) => (
                <li key={item.id} className="flex items-baseline justify-between gap-3 py-2.5">
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-kitchen">
                      {tOptions(`mealCategory.${item.meal_slot}` as never)}
                    </span>
                    {item.recipe_id ? (
                      <Link
                        href={`${ROUTES.recipes}/${item.recipe_id}`}
                        className="font-medium underline-offset-4 hover:underline"
                      >
                        {item.title}
                      </Link>
                    ) : (
                      <span className="font-medium">{item.title}</span>
                    )}
                  </span>
                  {item.kcal ? (
                    <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                      {number(item.kcal)} kcal
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">
              {plan ? t("menu.nothingToday") : t("menu.noPlan")}
            </p>
          )}
          {toBuy > 0 ? (
            <Link
              href={ROUTES.shopping}
              className="mt-3 flex items-center gap-2 rounded-control bg-kitchen-soft px-3 py-2.5 text-sm font-semibold text-kitchen"
            >
              <ShoppingCart aria-hidden="true" className="size-4" />
              {t("menu.toBuy", { count: toBuy })}
              <ChevronRight aria-hidden="true" className="ml-auto size-4" />
            </Link>
          ) : null}
        </Block>

        <Block
          title={t("eaten.title")}
          href={ROUTES.nutrition}
          linkLabel={t("eaten.journal")}
          accent="neutral"
        >
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="tabular-nums">
                <span className="font-condensed text-2xl font-extrabold">
                  {number(eaten.kcal)}
                </span>
                {targets ? (
                  <span className="text-muted-foreground">
                    {" "}
                    {t("eaten.of", { target: number(targets.target_kcal) })}
                  </span>
                ) : (
                  <span className="text-muted-foreground"> kcal</span>
                )}
              </p>
              {targets ? (
                <Meter
                  label={t("eaten.title")}
                  value={eaten.kcal}
                  max={targets.target_kcal}
                  valueText={`${number(eaten.kcal)} / ${number(targets.target_kcal)} kcal`}
                  className="mt-2 h-2"
                />
              ) : null}
            </div>
            <Link
              href={ROUTES.nutritionAdd}
              aria-label={t("eaten.add")}
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-muted text-foreground hover:bg-border"
            >
              <Plus aria-hidden="true" className="size-5" />
            </Link>
          </div>
        </Block>
      </div>
    </>
  );
}
