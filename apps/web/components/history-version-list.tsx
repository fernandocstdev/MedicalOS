import { capitalize, formatDateTime } from '@/lib/agenda';
import { authorText, historyFieldLabel, historyValueText, sortedChanges, type HistoryVersion } from '@/lib/patient-changes';

/** Versiones de los antecedentes con lo que decía antes y lo que dice ahora. */
export function HistoryVersionList({ versions, timeZone }: { versions: HistoryVersion[]; timeZone: string }) {
  return (
    <ol className="flex flex-col divide-y text-sm">
      {versions.map((version) => (
        <li key={version.id} className="break-inside-avoid py-3">
          <p>
            <span className="font-medium">{capitalize(formatDateTime(version.at, timeZone))}</span>
            <span className="text-muted-foreground"> · {authorText(version.by)}{version.initial && ' · primera versión'}</span>
          </p>
          <dl className="mt-2 flex flex-col gap-3">
            {sortedChanges(version).map(({ field, before, after }) => (
              <div key={field}>
                <dt className="text-muted-foreground">{historyFieldLabel(field)}</dt>
                {version.initial ? (
                  <dd className="whitespace-pre-line">{historyValueText(field, after)}</dd>
                ) : (
                  <dd className="mt-0.5 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                    <span className="min-w-0 wrap-anywhere whitespace-pre-line text-muted-foreground"><span className="text-xs">Antes: </span>{historyValueText(field, before)}</span>
                    <span className="min-w-0 wrap-anywhere whitespace-pre-line"><span className="text-xs text-muted-foreground">Después: </span>{historyValueText(field, after)}</span>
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
