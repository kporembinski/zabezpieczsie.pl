import { component$, useSignal } from "@builder.io/qwik";
import type { Attack, AttackType } from "~/types/Attack";

// Stacked bar chart of entries over time, rendered as plain HTML so it ships
// with the SSR markup and needs no chart library on the client. Colours match
// the type badges in attacks-table.tsx so a type looks the same in both places.
//
// Ranges end at the newest entry rather than today, so the server and the
// browser always compute the same buckets.

const SERIES: { type: AttackType; label: string; barClass: string }[] = [
  { type: "ransomware", label: "Ransomware", barClass: "bg-error" },
  { type: "wyciek_danych", label: "Wyciek danych", barClass: "bg-warning" },
];

type Range = "all" | "12m" | "6m" | "3m" | "1m";

const RANGES: { value: Range; label: string; unit: string }[] = [
  { value: "all", label: "Wszystkie lata", unit: "w każdym roku" },
  { value: "12m", label: "Rok", unit: "w każdym miesiącu" },
  { value: "6m", label: "Pół roku", unit: "w każdym miesiącu" },
  { value: "3m", label: "3 miesiące", unit: "w każdym tygodniu" },
  { value: "1m", label: "Miesiąc", unit: "w każdym dniu" },
];

type Bucket = {
  key: string;
  label: string; // tooltip / aria label
  axisLabel?: string; // shown under the bar; skipped for some bars to avoid crowding
  counts: Record<AttackType, number>;
  total: number;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const pad = (n: number) => String(n).padStart(2, "0");

const parseDay = (date: string): number => {
  const [year, month, day] = date.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
};

const dayKey = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(
    d.getUTCDate()
  )}`;
};

const dayLabel = (ms: number, withYear: boolean): string => {
  const d = new Date(ms);
  const base = `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}`;
  return withYear ? `${base}.${d.getUTCFullYear()}` : base;
};

const monthKeyBack = (key: string, count: number): string => {
  const [year, month] = key.split("-").map(Number);
  const index = year * 12 + (month - 1) - count;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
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
  keyOf: (attack: Attack) => string | null
): Bucket[] => {
  const byKey = new Map(buckets.map((bucket) => [bucket.key, bucket]));
  for (const attack of attacks) {
    const key = keyOf(attack);
    const bucket = key === null ? undefined : byKey.get(key);
    if (!bucket) continue;
    bucket.counts[attack.type] += 1;
    bucket.total += 1;
  }
  return buckets;
};

const hasDay = (attack: Attack) => attack.date.length >= 10;

const bucketYears = (
  attacks: Attack[],
  first: string,
  last: string
): Bucket[] => {
  const buckets: Bucket[] = [];
  for (
    let year = Number(first.slice(0, 4));
    year <= Number(last.slice(0, 4));
    year++
  ) {
    buckets.push(emptyBucket(String(year), String(year), String(year)));
  }
  return fill(buckets, attacks, (attack) => attack.date.slice(0, 4));
};

// The last `count` months up to the newest entry, empty months included.
const bucketMonths = (
  attacks: Attack[],
  last: string,
  count: number,
  labelEvery: number
): Bucket[] => {
  const buckets: Bucket[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const key = monthKeyBack(last.slice(0, 7), i);
    const [year, month] = key.split("-");
    buckets.push(
      emptyBucket(
        key,
        `${month}.${year}`,
        i % labelEvery === 0 ? `${month}.${year.slice(2)}` : undefined
      )
    );
  }
  return fill(buckets, attacks, (attack) => attack.date.slice(0, 7));
};

// Monday-based weeks; the newest entry's week is the last bar.
const bucketWeeks = (
  attacks: Attack[],
  last: string,
  count: number
): Bucket[] => {
  const lastDay = parseDay(last);
  const lastMonday =
    lastDay - ((new Date(lastDay).getUTCDay() + 6) % 7) * DAY_MS;
  const firstMonday = lastMonday - (count - 1) * 7 * DAY_MS;
  const buckets: Bucket[] = [];
  for (let i = 0; i < count; i++) {
    const monday = firstMonday + i * 7 * DAY_MS;
    buckets.push(
      emptyBucket(
        dayKey(monday),
        `Tydzień od ${dayLabel(monday, true)}`,
        (count - 1 - i) % 2 === 0 ? dayLabel(monday, false) : undefined
      )
    );
  }
  return fill(buckets, attacks, (attack) => {
    if (!hasDay(attack)) return null;
    const day = parseDay(attack.date);
    if (day < firstMonday) return null;
    return dayKey(
      firstMonday + Math.floor((day - firstMonday) / (7 * DAY_MS)) * 7 * DAY_MS
    );
  });
};

const bucketDays = (
  attacks: Attack[],
  last: string,
  count: number
): Bucket[] => {
  const lastDay = parseDay(last);
  const buckets: Bucket[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const day = lastDay - i * DAY_MS;
    buckets.push(
      emptyBucket(
        dayKey(day),
        dayLabel(day, true),
        i % 5 === 0 ? dayLabel(day, false) : undefined
      )
    );
  }
  return fill(buckets, attacks, (attack) =>
    hasDay(attack) ? attack.date.slice(0, 10) : null
  );
};

const buildBuckets = (
  range: Range,
  attacks: Attack[],
  first: string,
  last: string
): Bucket[] => {
  switch (range) {
    case "all":
      return bucketYears(attacks, first, last);
    case "12m":
      return bucketMonths(attacks, last, 12, 2);
    case "6m":
      return bucketMonths(attacks, last, 6, 1);
    case "3m":
      return bucketWeeks(attacks, last, 13);
    case "1m":
      return bucketDays(attacks, last, 30);
  }
};

// Weekly and daily views cannot place entries that only have a month
// (bezpiecznedane.gov.pl, some hand-added leaks); count the ones in range.
const countMonthOnly = (attacks: Attack[], buckets: Bucket[]): number => {
  const firstMonth = buckets[0].key.slice(0, 7);
  return attacks.filter(
    (attack) => !hasDay(attack) && attack.date.slice(0, 7) >= firstMonth
  ).length;
};

const entryWord = (n: number): string => {
  if (n === 1) return "wpis";
  const lastTwo = n % 100;
  const last = n % 10;
  return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)
    ? "wpisy"
    : "wpisów";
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
  const range = useSignal<Range>("12m");
  if (props.attacks.length === 0) return null;

  // The newest entry may have month precision only (YYYY-MM); treat it as the
  // first day of that month when anchoring the ranges.
  const dates = props.attacks.map((attack) => attack.date).sort();
  const first = dates[0];
  const newest = dates[dates.length - 1];
  const last =
    newest.length >= 10 ? newest.slice(0, 10) : `${newest.slice(0, 7)}-01`;
  const buckets = buildBuckets(range.value, props.attacks, first, last);
  const isFine = range.value === "3m" || range.value === "1m";
  const hiddenCount = isFine ? countMonthOnly(props.attacks, buckets) : 0;
  const currentRange = RANGES.find((r) => r.value === range.value) ?? RANGES[0];

  const maxTotal = Math.max(1, ...buckets.map((bucket) => bucket.total));
  const step = niceStep(maxTotal);
  const axisMax = Math.ceil(maxTotal / step) * step;
  const ticks: number[] = [];
  for (let value = 0; value <= axisMax; value += step) ticks.push(value);

  return (
    <figure class="mb-8">
      <figcaption class="mb-3">
        <h2 class="text-xl font-bold">Ataki i wycieki w czasie</h2>
        <p class="text-sm opacity-70">
          Liczba wpisów z poniższej listy {currentRange.unit}.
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
        <div class="join flex-wrap">
          {RANGES.map((button) => (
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
                aria-label={`Liczba ataków i wycieków ${currentRange.unit}`}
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
        {hiddenCount > 0 &&
          ` W tym widoku pomijamy ${hiddenCount} ${entryWord(
            hiddenCount
          )}, dla których znamy tylko miesiąc.`}
      </p>
    </figure>
  );
});
