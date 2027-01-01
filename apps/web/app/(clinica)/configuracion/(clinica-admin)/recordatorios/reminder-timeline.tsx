import { CalendarIcon, MailIcon, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Tres días bastan para la mayor anticipación (48 horas). La cita de ejemplo es el último, a las 10:30. */
const DAYS  = ['Domingo', 'Lunes', 'Martes'];
const TOTAL = DAYS.length * 24;
const VISIT = (DAYS.length - 1) * 24 + 10.5;
/** Horario de envío; el mismo que `reminders.service.ts` en la API */
const WINDOW = { from: 8, to: 21 };

const percent = (hours: number, of = TOTAL) => `${(hours / of) * 100}%`;
const MOVE = 'transition-transform duration-200 ease-out motion-reduce:transition-none';

/** Cuándo sale el correo de una cita, con un ejemplo. El dibujo repite lo que dice la frase. */
export function ReminderTimeline({ hoursBefore }: { hoursBefore: number }) {
  const sentAt = VISIT - hoursBefore;
  return (
    <section>
      <h2 className="font-semibold">Cuándo sale</h2>
      <p className="text-muted-foreground">Para una cita del martes a las 10:30, el correo sale el {DAYS[Math.floor(sentAt / 24)].toLowerCase()} a las 10:30.</p>

      <div aria-hidden className="mt-3 rounded-2xl border p-4 pb-3">
        <div className="relative h-32 overflow-x-clip">
          <div className="grid h-full grid-cols-3">
            {DAYS.map((day) => (
              <div key={day} className="relative border-l pl-2 text-xs text-muted-foreground">
                {day}
                <span className="absolute bottom-4 h-2 rounded-full bg-foreground/10" style={{ left: percent(WINDOW.from, 24), right: percent(24 - WINDOW.to, 24) }} />
              </div>
            ))}
          </div>
          {/* Mide 48 horas y se encoge hacia la cita */}
          <span className={cn('absolute bottom-4.75 h-0.5 origin-right bg-foreground', MOVE)}
            style={{ left: percent(VISIT - 48), width: percent(48), transform: `scaleX(${hoursBefore / 48})` }} />
          <Mark at={sentAt} icon={MailIcon} label="Correo" filled />
          <Mark at={VISIT} icon={CalendarIcon} label="Cita" />
        </div>
        <p className="mt-2.5 flex items-center gap-2 text-xs text-muted-foreground">
          <span className="h-2 w-5 shrink-0 rounded-full bg-foreground/10" />
          Horario en que se envían correos, de {WINDOW.from}:00 a {WINDOW.to}:00
        </p>
      </div>
    </section>
  );
}

/** Ocupa todo el ancho para moverse con `transform`: su 100 % son los tres días. */
const Mark = ({ at, icon: Icon, label, filled }: { at: number; icon: LucideIcon; label: string; filled?: boolean }) => (
  <div className={cn('absolute inset-x-0 top-9.5', MOVE)} style={{ transform: `translateX(${percent(at)})` }}>
    <div className="flex w-fit -translate-x-1/2 flex-col items-center">
      <span className={cn('flex h-6.5 items-center gap-1.25 rounded-full border border-foreground px-2.5 text-xs font-medium whitespace-nowrap', filled ? 'bg-foreground text-background' : 'bg-card')}>
        <Icon className="size-3.5" strokeWidth={1.75} />
        {label}
      </span>
      <span className="h-10 w-px bg-foreground" />
      <span className={cn('-mt-0.5 size-3 rounded-full border-2 border-foreground', filled ? 'bg-foreground' : 'bg-card')} />
    </div>
  </div>
);
