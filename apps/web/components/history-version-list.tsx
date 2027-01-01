import { capitalize, formatDateTime } from '@/lib/agenda';
import { authorText, historyFieldLabel, historyValueText, sortedChanges, type HistoryVersion } from '@/lib/patient-changes';

/** Versiones de los antecedentes con lo que decía antes y lo que dice ahora. */
export function HistoryVersionList({ versions, timeZone }: { versions: HistoryVersion[]; timeZone: string }) {
  return (
    <ol className="flex flex-col divide-y text-sm">
      {versions.map((version) => (
        <li key={version.id} className="break-inside-avoid py-4">
          <p className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
            <span className="font-semibold tabular-nums">{capitalize(formatDateTime(version.at, timeZone))}</span>
            <span className="text-xs wrap-anywhere text-muted-foreground">{authorText(version.by)}{version.initial && ', primera versión'}</span>
          </p>
          <dl className="mt-3 flex flex-col gap-3">
            {sortedChanges(version).map(({ field, before, after }) => (
              <div key={field}>
                <dt className="font-medium">{historyFieldLabel(field)}</dt>
                {version.initial ? (
                  <dd className="mt-0.5 wrap-anywhere whitespace-pre-line text-muted-foreground">{historyValueText(field, after)}</dd>
                ) : (
                  <dd className="mt-1 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
                    <span className="min-w-0 wrap-anywhere whitespace-pre-line text-muted-foreground"><span className="block text-xs">Antes</span>{historyValueText(field, before)}</span>
                    <span className="min-w-0 wrap-anywhere whitespace-pre-line"><span className="block text-xs text-muted-foreground">Después</span>{historyValueText(field, after)}</span>
                  </dd>
                )}
              </div>
            ))}
          </dl>
        </li>
      ))}
    </ol>
  );
}
