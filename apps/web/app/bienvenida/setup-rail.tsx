import { Building2Icon, CalendarClockIcon, CheckIcon, ReceiptTextIcon, ShieldCheckIcon, StethoscopeIcon, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { IconTile } from '@/components/onboarding-shell';
import { SETUP_STEPS, setupHref, type Onboarding, type SetupStepKey } from '@/lib/onboarding';
import { cn } from '@/lib/utils';

export const STEP_ICONS: Record<SetupStepKey, LucideIcon> = {
  clinic: Building2Icon, provider: StethoscopeIcon, schedule: CalendarClockIcon, services: ReceiptTextIcon, privacy: ShieldCheckIcon,
};

/** Los pasos y cuáles ya están: lista en escritorio; en tablet, una fila; en móvil, solo el nombre del actual. */
export function SetupRail({ tenantName, current, onboarding: { steps } }: {
  tenantName: string; current?: SetupStepKey; onboarding: Onboarding;
}) {
  const done = SETUP_STEPS.filter(({ key }) => steps[key]).length;
  return (
    <div className="flex flex-col gap-6">
      <div className="px-2.5 max-lg:hidden">
        <p className="text-lg leading-snug font-medium tracking-[-0.02em]">Configura tu consultorio</p>
        <p className="mt-1 text-muted-foreground wrap-anywhere">{tenantName} · {done} de {SETUP_STEPS.length} listos</p>
      </div>
      <nav aria-label="Pasos de la configuración">
        <ol className="flex md:justify-between md:gap-1 lg:flex-col">
          {SETUP_STEPS.map(({ key, slug, label, hint }) => {
            const isCurrent = key === current;
            return (
              <li key={key}>
                <Link href={setupHref(slug)} aria-current={isCurrent ? 'step' : undefined}
                  className={cn('relative flex min-h-11 items-center gap-2 rounded-xl p-0.5 transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring md:gap-3 md:pr-3 lg:p-2.5',
                    isCurrent ? 'bg-card shadow-xs max-md:pr-2.5 max-[22rem]:pr-0.5 dark:bg-sidebar-accent' : 'hover:bg-sidebar-accent')}>
                  {isCurrent && <span aria-hidden className="absolute inset-y-5 left-0 w-0.5 rounded-full bg-primary max-lg:hidden" />}
                  <IconTile icon={steps[key] && !isCurrent ? CheckIcon : STEP_ICONS[key]} tone={isCurrent ? 'active' : steps[key] ? 'done' : undefined} />
                  <span className={cn('min-w-0', isCurrent ? 'max-[22rem]:sr-only' : 'max-md:sr-only')}>
                    <span className="block font-medium">{label}</span>
                    <span className="block text-muted-foreground max-lg:hidden">{hint}</span>
                  </span>
                  {steps[key] && <span className="sr-only"> (listo)</span>}
                </Link>
              </li>
            );
          })}
        </ol>
      </nav>
    </div>
  );
}
