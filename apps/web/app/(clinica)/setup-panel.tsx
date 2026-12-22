import { CheckIcon, ChevronRightIcon } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { SETUP_STEPS, setupHref, type Onboarding } from '@/lib/onboarding';
import { cn } from '@/lib/utils';
import { hideSetupList } from '../bienvenida/actions';
import { PANEL, PANEL_TITLE } from './panel-styles';

/** "Primeros pasos" en el inicio del administrador: lo que falta por configurar. Se va al completarlo o al ocultarlo. */
export function SetupPanel({ onboarding: { steps, listHidden, hasTeam } }: { onboarding: Onboarding }) {
  const done = SETUP_STEPS.filter(({ key }) => steps[key]).length;
  if (listHidden || done === SETUP_STEPS.length) return null;

  const items = [
    ...SETUP_STEPS.map(({ key, slug, task }) => ({ href: setupHref(slug), task, done: steps[key], optional: false })),
    { href: '/configuracion/usuarios/nuevo', task: 'Invita a tu equipo', done: hasTeam, optional: true },
  ];

  return (
    <section className={cn(PANEL, 'mb-4 gap-4 lg:mb-5')} aria-labelledby="primeros-pasos">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="primeros-pasos" className={PANEL_TITLE}>Primeros pasos</h2>
          <p className="mt-1 text-muted-foreground">{done} de {SETUP_STEPS.length} listos para empezar a atender.</p>
        </div>
        <form action={hideSetupList}><Button type="submit" variant="ghost" size="sm">Ocultar</Button></form>
      </div>
      <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.href}>
            {item.done ? (
              <span className="flex min-h-11 items-center gap-3 text-muted-foreground">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-secondary text-accent-foreground"><CheckIcon aria-hidden className="size-3" /></span>
                <span>{item.task}<span className="sr-only"> (listo)</span></span>
              </span>
            ) : (
              <Link href={item.href} className="-mx-2 flex min-h-11 items-center gap-3 rounded-lg px-2 transition-colors duration-150 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                <span aria-hidden className="size-5 shrink-0 rounded-full border border-input" />
                <span className="flex-1 font-medium">{item.task}{item.optional && <span className="font-normal text-muted-foreground"> · Opcional</span>}</span>
                <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" strokeWidth={1.75} />
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
