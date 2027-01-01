import { CalendarIcon, ChartColumnIcon, HouseIcon, UsersIcon, WalletIcon } from 'lucide-react';
import { LogoMark } from '@/components/logo';
import { cn } from '@/lib/utils';

/** Superficie de una vista previa sobre el fondo. */
export const PREVIEW_CARD = 'rounded-2xl bg-card shadow-[0_1px_3px_rgb(0_0_0/0.08),0_18px_40px_-12px_rgb(0_0_0/0.16)]';

/** Lugar de un texto que aún no existe. El ancho va en `className`. */
export const Placeholder = ({ className }: { className: string }) => <span className={cn('block h-2 rounded-full bg-border', className)} />;

const NAV = [[HouseIcon, 'Inicio'], [CalendarIcon, 'Agenda'], [UsersIcon, 'Pacientes'], [WalletIcon, 'Cobros'], [ChartColumnIcon, 'Reportes']] as const;
const ROWS = [
  ['09:00', 'w-[38%]', 'bg-status-success-soft'], ['09:30', 'w-[30%]', 'bg-status-warning-soft'],
  ['10:00', 'w-[42%]', 'bg-status-info-soft'],    ['10:30', 'w-[34%]', 'bg-muted'],
] as const;

/** El sistema en miniatura, con el nombre y la dirección de la clínica. Decorativa: va en `side` de `AuthShell`. */
export function ClinicPreview({ name, host, firstName }: { name: string; host: string; firstName: string }) {
  const [subdomain, ...domain] = host.split('.');
  return (
    <div className={cn(PREVIEW_CARD, 'w-full max-w-[29rem] overflow-hidden text-[0.6875rem] leading-[1.45]')}>
      <div className="flex justify-center border-b px-3.5 py-2">
        <span className="max-w-4/5 truncate rounded-md bg-muted px-3.5 py-0.5 text-muted-foreground">
          <span className="font-medium text-foreground">{subdomain}</span>.{domain.join('.')}
        </span>
      </div>
      <div className="flex bg-background">
        <div className="flex w-28 shrink-0 flex-col gap-0.5 px-2 py-3">
          <LogoMark className="mx-2 mb-2.5 size-5" />
          {NAV.map(([Icon, label], index) => (
            <span key={label} className={cn('flex h-6.5 items-center gap-1.5 rounded-md px-2', index === 0 ? 'bg-card font-medium shadow-xs' : 'text-muted-foreground')}>
              <Icon className="size-3.5 shrink-0" strokeWidth={1.75} />{label}
            </span>
          ))}
        </div>
        <div className="my-1.5 mr-1.5 flex min-h-72 min-w-0 flex-1 flex-col gap-4 rounded-lg bg-card p-4.5">
          <div className="wrap-anywhere">
            <p className="line-clamp-3 text-base leading-tight font-semibold tracking-[-0.02em]">{name}</p>
            <p className="line-clamp-2 text-muted-foreground">{firstName ? `Buenos días, ${firstName}` : 'Buenos días'}</p>
          </div>
          <div className="flex gap-2">
            {[0, 1, 2].map((item) => (
              <span key={item} className="flex flex-1 flex-col gap-2 rounded-lg bg-muted p-2.5"><Placeholder className="h-1.5 w-3/5" /><Placeholder className="h-3 w-2/5" /></span>
            ))}
          </div>
          <div>
            <p className="mb-1 font-semibold">Citas de hoy</p>
            {ROWS.map(([time, width, tone]) => (
              <span key={time} className="flex h-8.5 items-center gap-2.5 border-b">
                <span className="w-8 text-muted-foreground tabular-nums">{time}</span>
                <span className="size-5 shrink-0 rounded-full bg-secondary" />
                <Placeholder className={width} />
                <span className={cn('ml-auto h-3.5 w-13 rounded-full', tone)} />
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
