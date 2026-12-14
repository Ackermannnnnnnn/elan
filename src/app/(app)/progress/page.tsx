import { CalendarCheck, ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Meter } from "@/components/ui/meter";
import { SegmentedLinks } from "@/components/ui/segmented-links";
import { BmiCard } from "@/features/tracking/bmi-card";
import { ROUTES } from "@/config/routes";
import { getActiveGoal, getTargetsOn, listGoalHistory } from "@/data/plan";
import { getOwnProfile, getToday } from "@/data/profile";
import { listMeasurements, listWeights } from "@/data/tracking";
import { shouldRecalculate } from "@/domain/energy";
import {
  analyzeTrend,
  directionForGoal,
  movingAverage,
  weightProgress,
} from "@/domain/weight-trend";
import { RecalculateNotice } from "@/features/targets/recalculate-notice";
import { DeleteEntryButton } from "@/features/tracking/delete-buttons";
import { MeasurementForm } from "@/features/tracking/measurement-form";
import { WeightChart } from "@/features/tracking/weight-chart";
import { WeightForm } from "@/features/tracking/weight-form";
import { QuickWeigh } from "@/features/today/quick-weigh";
import { addDays } from "@/lib/dates";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Progress");
  return { title: t("title") };
}

const RANGES = { "7": 7, "30": 30, "90": 90, all: null } as const;
type RangeKey = keyof typeof RANGES;
const isRange = (value: unknown): value is RangeKey => typeof value === "string" && value in RANGES;

export default async function ProgressPage({ searchParams }: PageProps<"/progress">) {
  const params = await searchParams;
  const range: RangeKey = isRange(params.range) ? params.range : "30";

  const today = await getToday();
  const [weights, goal, targets, measurements, goals, profile, t, tOptions, format] =
    await Promise.all([
      listWeights(),
      getActiveGoal(),
      getTargetsOn(today),
      listMeasurements(),
      listGoalHistory(),
      getOwnProfile(),
      getTranslations("Progress"),
      getTranslations("Options"),
      getFormatter(),
    ]);

  const kg = (value: number, digits = 1) =>
    format.number(value, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const signedKg = (value: number, digits = 1) =>
    (value > 0 ? "+" : value < 0 ? "−" : "") + kg(Math.abs(value), digits);
  const day = (date: string, month: "short" | "long" = "long") =>
    format.dateTime(new Date(`${date}T12:00:00Z`), {
      day: "numeric",
      month,
      year: "numeric",
      timeZone: "UTC",
    });

  const points = weights.map((entry) => ({ date: entry.measured_on, weightKg: entry.weight_kg }));
  const trendPoints = movingAverage(points);
  const latest = trendPoints.at(-1);
  const targetKg = goal?.target_weight_kg ?? null;

  const rangeDays = RANGES[range];
  const rangeStart = rangeDays === null ? null : addDays(today, -(rangeDays - 1));
  const visible = rangeStart
    ? trendPoints.filter((point) => point.date >= rangeStart)
    : trendPoints;

  const progress = latest
    ? weightProgress({
        startKg: goal?.start_weight_kg ?? trendPoints[0]!.weightKg,
        currentKg: latest.weightKg,
        targetKg,
      })
    : null;
  const trend = analyzeTrend(points, today, directionForGoal(goal?.goal_type));

  const calculationWeight = (targets?.inputs as { weight_kg?: unknown } | null)?.weight_kg;
  const suggestRecalculation =
    latest !== undefined &&
    targets?.source === "calculated" &&
    typeof calculationWeight === "number" &&
    shouldRecalculate(calculationWeight, latest.weightKg);

  const history = [...trendPoints].reverse();
  const notesByDate = new Map(weights.map((entry) => [entry.measured_on, entry]));

  const fold = (title: string, extra: string | null, children: React.ReactNode, id?: string) => (
    <details id={id} className="group rounded-card bg-surface">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 font-semibold [&::-webkit-details-marker]:hidden">
        <span>
          {title}
          {extra ? <span className="ml-2 font-normal text-muted-foreground">{extra}</span> : null}
        </span>
        <ChevronDown
          aria-hidden="true"
          className="size-5 text-muted-foreground transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="px-4 pb-4">{children}</div>
    </details>
  );
  const weighedToday = latest?.date === today;

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="font-condensed text-[2rem] leading-tight font-extrabold">{t("title")}</h1>
        <Button asChild variant="secondary" size="sm">
          <Link href={ROUTES.habits}>
            <CalendarCheck aria-hidden="true" />
            {t("habitsLink")}
          </Link>
        </Button>
      </div>

      <div className="flex flex-col gap-3">
        <section
          id="weight"
          aria-labelledby="weight-title"
          className="scroll-mt-4 rounded-card bg-surface p-4 sm:p-5"
        >
          <h2 id="weight-title" className="sr-only">
            {t("chart.title")}
          </h2>
          {latest ? (
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
              <p className="font-condensed text-[3rem] leading-none font-extrabold text-weight">
                {kg(latest.weightKg)}
                <span className="ml-1 text-2xl">kg</span>
              </p>
              {progress ? (
                <p className="pb-1 text-sm text-muted-foreground">
                  {t("stats.sinceShort", { change: signedKg(progress.changeKg) })}
                </p>
              ) : null}
            </div>
          ) : (
            <p className="text-muted-foreground">{t("chart.empty")}</p>
          )}

          {trendPoints.length > 0 ? (
            <div className="mt-4">
              <SegmentedLinks
                label={t("chart.range")}
                fill
                className="mb-3"
                items={(Object.keys(RANGES) as RangeKey[]).map((key) => ({
                  href: key === "30" ? ROUTES.progress : `${ROUTES.progress}?range=${key}`,
                  label: t(`chart.r${key}`),
                  current: key === range,
                }))}
              />
              {visible.length === 0 ? (
                <p className="text-muted-foreground">{t("chart.emptyRange")}</p>
              ) : (
                <WeightChart
                  points={visible}
                  targetKg={targetKg}
                  height={220}
                  labels={{
                    weighIns: t("chart.weighIns"),
                    average: t("chart.average"),
                    target: targetKg === null ? "" : t("chart.target", { weight: kg(targetKg) }),
                    description: `${t("chart.title")}. ${t("chart.kgAxis")}.`,
                  }}
                />
              )}
            </div>
          ) : null}

          <div className="mt-4 border-t border-border pt-4">
            {weighedToday ? (
              <p className="text-sm text-muted-foreground">{t("weighedToday")}</p>
            ) : (
              <QuickWeigh today={today} />
            )}
            <details className="mt-2">
              <summary className="cursor-pointer text-sm font-medium text-muted-foreground">
                {t("otherDate")}
              </summary>
              <div className="mt-3">
                <WeightForm today={today} />
              </div>
            </details>
          </div>
        </section>

        {latest && progress ? (
          <dl className="grid grid-cols-2 gap-3">
            <div className="rounded-card bg-surface p-4">
              <dt className="text-sm text-muted-foreground">{t("stats.trend")}</dt>
              <dd className="mt-1 font-condensed text-2xl font-extrabold">
                {trend.weeklyRateKg === null
                  ? "—"
                  : t("stats.perWeekShort", { rate: signedKg(trend.weeklyRateKg, 1) })}
              </dd>
            </div>
            <div className="rounded-card bg-surface p-4">
              <dt className="text-sm text-muted-foreground">{t("stats.remaining")}</dt>
              <dd className="mt-1 font-condensed text-2xl font-extrabold">
                {progress.remainingKg === null
                  ? "—"
                  : progress.percent === 100
                    ? t("stats.reached")
                    : `${kg(progress.remainingKg)} kg`}
              </dd>
              {progress.percent !== null ? (
                <Meter
                  label={t("stats.remaining")}
                  value={progress.percent}
                  max={100}
                  valueText={t("stats.progress", { percent: progress.percent })}
                  className="mt-2 h-1.5"
                />
              ) : null}
            </div>
          </dl>
        ) : null}

        {latest ? (
          <p className="px-1 text-sm text-muted-foreground">
            {t(`trend.${trend.status}`, { count: trend.entriesInWindow })}
          </p>
        ) : null}

        {suggestRecalculation && typeof calculationWeight === "number" && latest ? (
          <RecalculateNotice delta={signedKg(latest.weightKg - calculationWeight)} />
        ) : null}

        {latest && profile?.height_cm
          ? fold(
              t("bmiTitle"),
              null,
              <BmiCard weightKg={latest.weightKg} heightCm={profile.height_cm} bare />,
            )
          : null}

        {history.length > 0
          ? fold(
              t("history.title"),
              String(history.length),
              <div className="-mx-4 overflow-x-auto">
                <table className="w-full min-w-[22rem] text-left text-[0.9375rem]">
                  <thead>
                    <tr className="border-b border-border text-sm text-muted-foreground">
                      <th scope="col" className="px-4 py-2 font-medium">
                        {t("history.date")}
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        {t("history.weight")}
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        {t("history.average")}
                      </th>
                      <th scope="col" className="px-4 py-2 text-right font-medium">
                        <span className="sr-only">{t("history.actions")}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.slice(0, 60).map((point) => {
                      const entry = notesByDate.get(point.date);
                      return (
                        <tr key={point.date} className="border-b border-border last:border-b-0">
                          <th scope="row" className="px-4 py-2.5 font-normal">
                            {day(point.date, "short")}
                            {entry?.note ? (
                              <span className="block text-sm text-muted-foreground">
                                {entry.note}
                              </span>
                            ) : null}
                          </th>
                          <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                            {kg(point.weightKg)} kg
                          </td>
                          <td className="px-3 py-2.5 text-right text-muted-foreground tabular-nums">
                            {kg(point.averageKg)} kg
                          </td>
                          <td className="px-4 py-1 text-right">
                            {entry ? (
                              <DeleteEntryButton
                                kind="weight"
                                id={entry.id}
                                label={t("history.delete", { date: day(point.date) })}
                              />
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>,
            )
          : null}

        {fold(
          t("measurements.title"),
          measurements.length > 0 ? String(measurements.length) : null,
          <>
            <p className="mb-4 text-sm text-muted-foreground">{t("measurements.lead")}</p>
            <MeasurementForm today={today} />

            {measurements.length === 0 ? (
              <p className="mt-6 text-muted-foreground">{t("measurements.empty")}</p>
            ) : (
              <div className="-mx-4 mt-6 overflow-x-auto">
                <table className="w-full min-w-[34rem] text-left text-[0.9375rem]">
                  <thead>
                    <tr className="border-b border-border text-sm text-muted-foreground">
                      <th scope="col" className="px-4 py-2 font-medium">
                        {t("history.date")}
                      </th>
                      {(["waist", "hips", "chest", "arm", "thigh"] as const).map((key) => (
                        <th key={key} scope="col" className="px-3 py-2 text-right font-medium">
                          {t(`measurements.${key}`)}
                        </th>
                      ))}
                      <th scope="col" className="px-4 py-2">
                        <span className="sr-only">{t("history.actions")}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {measurements.map((row) => (
                      <tr key={row.id} className="border-b border-border last:border-b-0">
                        <th scope="row" className="px-4 py-2.5 font-normal whitespace-nowrap">
                          {day(row.measured_on, "short")}
                        </th>
                        {[row.waist_cm, row.hips_cm, row.chest_cm, row.arm_cm, row.thigh_cm].map(
                          (value, index) => (
                            <td key={index} className="px-3 py-2.5 text-right tabular-nums">
                              {value === null ? (
                                <span className="text-muted-foreground">—</span>
                              ) : (
                                `${kg(value)} cm`
                              )}
                            </td>
                          ),
                        )}
                        <td className="px-4 py-1 text-right">
                          <DeleteEntryButton
                            kind="measurement"
                            id={row.id}
                            label={t("measurements.delete", { date: day(row.measured_on) })}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>,
        )}

        {goals.length > 0
          ? fold(
              t("goals.title"),
              null,
              <ul className="flex flex-col">
                {goals.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border py-3 first:pt-0 last:border-b-0 last:pb-0"
                  >
                    <span>
                      <span className="font-semibold">
                        {tOptions(`goalType.${entry.goal_type}.label`)}
                      </span>
                      <span className="block text-sm text-muted-foreground">
                        {t("goals.since", { date: day(entry.started_on) })}
                        {entry.target_weight_kg !== null
                          ? `, ${t("goals.target", { weight: kg(entry.target_weight_kg) })}`
                          : ""}
                      </span>
                    </span>
                    <Badge variant={entry.status === "active" ? "primary" : "neutral"}>
                      {t(`goals.${entry.status}`)}
                    </Badge>
                  </li>
                ))}
              </ul>,
            )
          : null}
      </div>
    </>
  );
}
