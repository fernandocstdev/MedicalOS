import { ChevronRightIcon, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

/** Opción de una pregunta, en tarjeta. Va dentro de un `fieldset` con las demás del mismo `name`. */
export function ChoiceCard({ name, value, checked, onSelect, icon: Icon, title, description }: {
  name: string; value: string; checked: boolean; onSelect: () => void; icon: LucideIcon; title: string; description: string;
}) {
  return (
    <label className="flex cursor-pointer gap-3 rounded-xl border border-input p-3.5 transition-colors duration-150 hover:bg-muted has-checked:border-primary has-checked:ring-1 has-checked:ring-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
      <Icon aria-hidden className="mt-px size-4.5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{title}</span>
        <span className="block text-muted-foreground">{description}</span>
      </span>
      <input type="radio" name={name} value={value} checked={checked} onChange={onSelect}
        className="mt-0.5 size-4 shrink-0 cursor-pointer appearance-none rounded-full border border-muted-foreground/70 bg-card outline-none checked:border-[5px] checked:border-primary" />
    </label>
  );
}

/** Renglones para ir a otra pantalla. */
export const LinkRows = ({ label, children }: { label?: string; children: ReactNode }) => <ul aria-label={label} className="divide-y border-y">{children}</ul>;

/** `lead`: un ícono, un número o unas iniciales. */
export function LinkRow({ href, lead, title, description }: { href: string; lead: ReactNode; title: string; description: string }) {
  return (
    <li>
      <Link href={href} className="-mx-2.5 flex min-h-14 items-center gap-3 rounded-lg px-2.5 py-3 outline-none transition-colors duration-150 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4.5 [&_svg]:shrink-0 [&_svg]:text-muted-foreground">
        {lead}
        <span className="min-w-0 flex-1 wrap-anywhere">
          <span className="block font-medium">{title}</span>
          <span className="block text-muted-foreground">{description}</span>
        </span>
        <ChevronRightIcon aria-hidden strokeWidth={1.75} />
      </Link>
    </li>
  );
}
