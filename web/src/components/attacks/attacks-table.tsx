import { $, component$, useStore } from "@builder.io/qwik";
import type { Attack, AttackType, DataType } from "~/types/Attack";
import { DATA_TYPE_LABELS, SENSITIVE_DATA_TYPES, sortDataTypes } from "~/data/attack-labels";

const TYPE_LABELS: Record<AttackType, string> = {
  ransomware: 'Ransomware',
  wyciek_danych: 'Wyciek danych',
};

const TYPE_BADGE_CLASS: Record<AttackType, string> = {
  ransomware: 'badge-error',
  wyciek_danych: 'badge-warning',
};

const formatMonthLabel = (date: string): string => {
  const [year, month] = date.split('-');
  return month ? `${month}.${year}` : year;
};

const formatDatePl = (date: string): string => {
  const [year, month, day] = date.split('-');
  if (day) return `${day}.${month}.${year}`;
  if (month) return `${month}.${year}`;
  return year;
};

const formatDiscovered = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}.${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
};

// Newest month first; within a month verified entries go on top (bezpiecznedane
// only has month precision, so a plain date compare would push them to the end).
const compareAttacks = (a: Attack, b: Attack): number => {
  const monthA = a.date.slice(0, 7);
  const monthB = b.date.slice(0, 7);
  if (monthA !== monthB) return monthA < monthB ? 1 : -1;
  if (a.verified !== b.verified) return a.verified ? -1 : 1;
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  return 0;
};

type Group = { label: string; items: Attack[] };

const groupByMonth = (attacks: Attack[]): Group[] => {
  const groups: Group[] = [];
  for (const attack of attacks) {
    const label = formatMonthLabel(attack.date);
    const last = groups.at(-1);
    if (last && last.label === label) {
      last.items.push(attack);
    } else {
      groups.push({ label, items: [attack] });
    }
  }
  return groups;
};

const MONTHS_PER_PAGE = 6;

export default component$((props: { attacks: Attack[] }) => {
  const filterState = useStore<{ dataType: 'all' | DataType; visibleMonths: number }>({
    dataType: 'all',
    visibleMonths: MONTHS_PER_PAGE,
  });

  const sorted = [...props.attacks].sort(compareAttacks);
  const filtered = sorted.filter(
    (attack) => filterState.dataType === 'all' || attack.dataTypes?.includes(filterState.dataType)
  );
  const allGroups = groupByMonth(filtered);
  const groups = allGroups.slice(0, filterState.visibleMonths);
  const hasMore = allGroups.length > groups.length;

  const counts = new Map<DataType, number>();
  for (const attack of props.attacks) {
    for (const dataType of attack.dataTypes ?? []) {
      counts.set(dataType, (counts.get(dataType) ?? 0) + 1);
    }
  }
  const filterTypes = sortDataTypes([...counts.keys()].filter((dataType) => dataType !== 'inne'));
  const selectDataType = $((value: 'all' | DataType) => {
    filterState.dataType = filterState.dataType === value ? 'all' : value;
    filterState.visibleMonths = MONTHS_PER_PAGE;
  });

  return (
    <div>
      <div class="flex flex-wrap items-center gap-2 my-4">
        <span class="text-sm opacity-70 mr-1">Co wyciekło:</span>
        <button
          class={`btn btn-sm ${filterState.dataType === 'all' ? 'btn-primary' : ''}`}
          onClick$={() => selectDataType('all')}
        >
          Wszystkie
        </button>
        {filterTypes.map((dataType) => (
          <button
            key={dataType}
            class={`btn btn-sm ${
              filterState.dataType === dataType
                ? 'btn-primary'
                : SENSITIVE_DATA_TYPES.has(dataType)
                  ? 'btn-outline btn-error'
                  : ''
            }`}
            aria-pressed={filterState.dataType === dataType}
            onClick$={() => selectDataType(dataType)}
          >
            {DATA_TYPE_LABELS[dataType]} ({counts.get(dataType)})
          </button>
        ))}
      </div>

      {groups.length === 0 && <p class="opacity-70">Brak danych do wyświetlenia.</p>}

      {groups.map((group) => (
        <div key={group.label} class="mb-8">
          <h3 class="text-lg font-bold mb-2 capitalize">{group.label}</h3>
          <div class="join join-vertical w-full">
            {group.items.map((attack, index) => (
              <div
                key={`${attack.source}-${attack.company}-${attack.date}-${index}`}
                class="p-4 rounded bg-base-200 mb-2"
              >
                <div class="flex flex-wrap items-center gap-2 justify-between">
                  <span class="font-bold">{attack.company}</span>
                  <div class="flex gap-2 items-center flex-wrap">
                    {attack.sector && <span class="badge badge-ghost">{attack.sector}</span>}
                    <span class={`badge ${TYPE_BADGE_CLASS[attack.type]}`}>
                      {TYPE_LABELS[attack.type]}
                    </span>
                    {!attack.verified && (
                      <span
                        class="badge badge-error tooltip tooltip-left"
                        data-tip="Deklaracja grupy przestępczej, niepotwierdzona przez ofiarę"
                        title="Deklaracja grupy przestępczej, niepotwierdzona przez ofiarę"
                        aria-label="Deklaracja grupy przestępczej, niepotwierdzona przez ofiarę"
                      >
                        ⚠ niepotwierdzone
                      </span>
                    )}
                  </div>
                </div>
                <p class="text-xs opacity-60 mt-1">
                  {attack.type === 'ransomware' ? 'Szacowana data ataku' : 'Data wycieku'}: {formatDatePl(attack.date)}
                  {attack.discovered && <> · Wykryto: {formatDiscovered(attack.discovered)}</>}
                </p>
                {attack.description && (
                  <p class="text-sm opacity-70 mt-2">{attack.description}</p>
                )}
                {attack.dataTypes && (
                  <div class="flex flex-wrap items-center gap-1 mt-2">
                    <span class="text-xs opacity-60 mr-1">Wyciekło:</span>
                    {attack.dataTypes.length === 0 && (
                      <span class="text-xs opacity-60 italic">zakres nieustalony</span>
                    )}
                    {sortDataTypes(attack.dataTypes).map((dataType) => (
                      <span
                        key={dataType}
                        class={`badge badge-sm ${SENSITIVE_DATA_TYPES.has(dataType) ? 'badge-error' : 'badge-outline'}`}
                      >
                        {DATA_TYPE_LABELS[dataType]}
                      </span>
                    ))}
                  </div>
                )}
                <a
                  href={attack.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  class="text-xs link mt-2 inline-block"
                >
                  Źródło: {attack.source}
                </a>
              </div>
            ))}
          </div>
        </div>
      ))}

      {hasMore && (
        <button
          class="btn btn-sm w-full"
          onClick$={() => (filterState.visibleMonths += MONTHS_PER_PAGE)}
        >
          Pokaż więcej
        </button>
      )}
    </div>
  );
});
