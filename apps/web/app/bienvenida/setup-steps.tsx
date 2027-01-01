import { CheckIcon } from 'lucide-react';
import Link from 'next/link';
import { SETUP_STEPS, setupHref, type Onboarding, type SetupStepKey } from '@/lib/onboarding';
import { cn } from '@/lib/utils';

/** Los pasos en una línea de avance, sobre el formulario; en tablet y móvil se lee solo el nombre del actual. */
export function SetupSteps({ current, onboarding: { steps } }: { current?: SetupStepKey; onboarding: Onboarding }) {
  const index = SETUP_STEPS.findIndex(({ key }) => key === current);
  return (
    <nav aria-label="Pasos de la configuración" className="mb-7 text-xs">
      <p className="text-muted-foreground lg:hidden">{index < 0 ? 'Resumen' : `Paso ${index + 1} de ${SETUP_STEPS.length} · ${SETUP_STEPS[index].label}`}</p>
      <ol className="flex gap-1.5 max-lg:-mt-3 max-lg:-mb-2">
        {SETUP_STEPS.map(({ key, slug, label }) => {
          const isCurrent = key === current;
          return (
            <li key={key} className="min-w-0 flex-1">
              <Link href={setupHref(slug)} aria-current={isCurrent ? 'step' : undefined}
                className={cn('block rounded-sm py-1.5 outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-lg:py-5',
                  isCurrent ? 'font-medium' : 'text-muted-foreground')}>
                <span aria-hidden className={cn('block h-0.75 rounded-full', isCurrent ? 'bg-primary' : steps[key] ? 'bg-status-success/70' : 'bg-input')} />
                <span className="mt-1.5 flex items-center gap-1 max-lg:sr-only">
                  {label}
                  {steps[key] && <><CheckIcon aria-hidden className="size-3 shrink-0 text-status-success" strokeWidth={2.4} /><span className="sr-only"> (listo)</span></>}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
