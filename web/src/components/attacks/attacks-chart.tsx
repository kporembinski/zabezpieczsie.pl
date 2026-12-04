import { component$, useSignal } from "@builder.io/qwik";
import type { Attack, AttackType } from "~/types/Attack";

// Stacked bar chart (monthly for the last two years, yearly for all data), rendered as plain HTML so it ships with the SSR
// markup and needs no chart library on the client. Colours match the type
// badges in attacks-table.tsx so a type looks the same in the chart and the list.

const SERIES: { type: AttackType; label: string; barClass: string }[] = [
  { type: "ransomware", label: "Ransomware", barClass: "bg-error" },
  { type: "wyciek_danych", label: "Wyciek danych", barClass: "bg-warning" },
];

type Range = "24m" | "all";

type Bucket = {
  key: string;
  label: string; // tooltip / aria label, e.g. "07.2026" or "2024"
  axisLabel?: string; // shown under the bar; omitted for most months to avoid crowding
  counts: Record<AttackType, number>;
  total: number;
};

const MONTHS_IN_RECENT_RANGE = 24;

const nextMonth = (key: string): string => {
  const [year, month] = key.split("-").map(Number);
  return month === 12
    ? `${year + 1}-01`
    : `${year}-${String(month + 1).padStart(2, "0")}`;
};

const monthsBack = (key: string, count: number): string => {
  const [year, month] = key.split("-").map(Number);
  const index = year * 12 + (month - 1) - count;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(
    2,
    "0"
  )}`;
};

const emptyBucket = (
  key: string,
  label: string,
  axisLabel?: string
): Bucket => ({
  key,
  label,
  axisLabel,
  counts: { ransomware: 0, wyciek_danych: 0 },
  total: 0,
});

const fill = (
  buckets: Bucket[],
  attacks: Attack[],
  keyOf: (attack: Attack) => string
) => {
  const byKey = new Map(buckets.map((bucket) => [bucket.key, bucket]));
  for (const attack of attacks) {
    const bucket = byKey.get(keyOf(attack));
    if (!bucket) continue;
    bucket.counts[attack.type] += 1;
    bucket.total += 1;
  }
  return buckets;
};

// The last 24 months up to the newest entry, empty months included, so the
// time axis is continuous. A label every third month keeps the axis readable.
const bucketRecentMonths = (attacks: Attack[], lastKey: string): Bucket[] => {
  const buckets: Bucket[] = [];
  let key = monthsBack(lastKey, MONTHS_IN_RECENT_RANGE - 1);
  for (let i = 0; i < MONTHS_IN_RECENT_RANGE; i++, key = nextMonth(key)) {
    const [year, month] = key.split("-");
    const label = `${month}.${year}`;
    const showLabel = (MONTHS_IN_RECENT_RANGE - 1 - i) % 3 === 0;
    buckets.push(
      emptyBucket(
        key,
        label,
        showLabel ? `${month}.${year.slice(2)}` : undefined
      )
    );
  }
  return fill(buckets, attacks, (attack) => attack.date.slice(0, 7));
};

const bucketYears = (
  attacks: Attack[],
  firstYear: number,
  lastYear: number
): Bucket[] => {
  const buckets: Bucket[] = [];
  for (let year = firstYear; year <= lastYear; year++) {
    buckets.push(emptyBucket(String(year), String(year), String(year)));
  }
  return fill(buckets, attacks, (attack) => attack.date.slice(0, 4));
};

const niceStep = (max: number): number => {
  if (max <= 5) return 1;
  if (max <= 10) return 2;
  if (max <= 25) return 5;
  return 10;
};

const leakWord = (n: number): string => {
  if (n === 1) return "wyciek";
  const lastTwo = n % 100;
  const last = n % 10;
  return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)
    ? "wycieki"
    : "wycieków";
};

const describe = (bucket: Bucket): string =>
  `${bucket.label}: ${bucket.counts.ransomware} ransomware, ${
    bucket.counts.wyciek_danych
  } ${leakWord(bucket.counts.wyciek_danych)}`;

export default component$((props: { attacks: Attack[] }) => {
  const range = useSignal<Range>("24m");
  if (props.attacks.length === 0) return null;

  const dates = props.attacks.map((attack) => attack.date).sort();
  const first = dates[0];
  const last = dates[dates.length - 1];
  const buckets =
    range.value === "24m"
      ? bucketRecentMonths(props.attacks, last.slice(0, 7))
      : bucketYears(
          props.attacks,
          Number(first.slice(0, 4)),
          Number(last.slice(0, 4))
        );
  const rangeButtons: { value: Range; label: string }[] = [
    { value: "24m", label: "Ostatnie 2 lata" },
    { value: "all", label: "Wszystkie lata" },
  ];

  const maxTotal = Math.max(...buckets.map((bucket) => bucket.total));
  const step = niceStep(maxTotal);
  const axisMax = Math.ceil(maxTotal / step) * step;
  const ticks: number[] = [];
  for (let value = 0; value <= axisMax; value += step) ticks.push(value);

  return (
    <figure class="mb-8">
      <figcaption class="mb-3">
        <h2 class="text-xl font-bold">Ataki i wycieki w czasie</h2>
        <p class="text-sm opacity-70">
          Liczba wpisów z poniższej listy{" "}
          {range.value === "24m" ? "w każdym miesiącu" : "w każdym roku"}.
        </p>
      </figcaption>

      <div class="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div class="flex gap-4 text-sm" aria-hidden="true">
          {SERIES.map((series) => (
            <span key={series.type} class="flex items-center gap-2">
              <span
                class={`inline-block w-3 h-3 rounded-sm ${series.barClass}`}
              />
              {series.label}
            </span>
          ))}
        </div>
        <div class="join">
          {rangeButtons.map((button) => (
            <button
              key={button.value}
              class={`btn btn-xs join-item ${
                range.value === button.value ? "btn-primary" : ""
              }`}
              aria-pressed={range.value === button.value}
              onClick$={() => {
                range.value = button.value;
              }}
            >
              {button.label}
            </button>
          ))}
        </div>
      </div>

      <div class="flex">
        {/* Y axis */}
        <div
          class="relative h-48 w-6 shrink-0 text-xs opacity-60"
          aria-hidden="true"
        >
          {ticks.map((tick) => (
            <span
              key={tick}
              class="absolute right-1 leading-none"
              style={{
                bottom: `${(tick / axisMax) * 100}%`,
                transform: "translateY(50%)",
              }}
            >
              {tick}
            </span>
          ))}
        </div>

        <div class="flex-1 min-w-0">
          <div>
            {/* Plot */}
            <div class="relative h-48">
              {ticks.map((tick) => (
                <div
                  key={tick}
                  class={`absolute inset-x-0 border-t ${
                    tick === 0
                      ? "border-base-content/40"
                      : "border-base-content/10"
                  }`}
                  style={{ bottom: `${(tick / axisMax) * 100}%` }}
                  aria-hidden="true"
                />
              ))}
              <ul
                class="absolute inset-0 flex items-end gap-[2px]"
                aria-label={`Liczba ataków i wycieków w kolejnych ${
                  range.value === "24m" ? "miesiącach" : "latach"
                }`}
              >
                {buckets.map((bucket, index) => (
                  <li
                    key={bucket.key}
                    class={`tooltip ${
                      index < 3
                        ? "tooltip-right"
                        : index > buckets.length - 4
                        ? "tooltip-left"
                        : "tooltip-top"
                    } flex-1 h-full flex flex-col justify-end hover:bg-base-content/5 focus:bg-base-content/5 focus:outline-none rounded-t`}
                    data-tip={describe(bucket)}
                    aria-label={describe(bucket)}
                    tabIndex={0}
                  >
                    <div
                      class="flex flex-col-reverse gap-[2px] w-full"
                      style={{ height: `${(bucket.total / axisMax) * 100}%` }}
                    >
                      {SERIES.map((series) =>
                        bucket.counts[series.type] > 0 ? (
                          <div
                            key={series.type}
                            class={`${series.barClass} w-full last:rounded-t`}
                            style={{
                              flexGrow: bucket.counts[series.type],
                              flexBasis: 0,
                            }}
                          />
                        ) : null
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            {/* X axis */}
            <div
              class="flex gap-[2px] text-xs opacity-60 mt-1 h-4"
              aria-hidden="true"
            >
              {buckets.map((bucket) => (
                <div key={bucket.key} class="flex-1 relative">
                  {bucket.axisLabel && (
                    <span class="absolute left-1/2 -translate-x-1/2 whitespace-nowrap">
                      {bucket.axisLabel}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <p class="text-xs opacity-60 mt-3">
        Wykres pokazuje tylko incydenty z naszej listy, a nie pełną statystykę
        dla Polski. Część wycieków dodajemy ręcznie na podstawie artykułów, więc
        ostatnie miesiące mogą być opisane pełniej niż wcześniejsze.
      </p>
    </figure>
  );
});
