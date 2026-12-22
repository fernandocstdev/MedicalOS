import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { IconTile } from '@/components/onboarding-shell';
import { cn } from '@/lib/utils';

interface Content { icon: LucideIcon; title: string; description: string }

const CARD = 'relative flex h-full flex-col rounded-xl border bg-card p-4 text-sm transition-colors duration-150 hover:bg-muted/50';

const Body = ({ icon, title, description }: Content) => (
  <>
    <IconTile icon={icon} className="mb-4" />
    <span className="font-medium">{title}</span>
    <span className="mt-0.5 text-muted-foreground">{description}</span>
  </>
);

/** Opción de una pregunta, en tarjeta. Va dentro de un `fieldset` con las demás del mismo `name`. */
export function ChoiceCard({ name, value, checked, onSelect, ...content }: Content & {
  name: string; value: string; checked: boolean; onSelect: () => void;
}) {
  return (
    <label className={cn(CARD, 'cursor-pointer has-checked:border-primary has-checked:bg-card has-checked:ring-1 has-checked:ring-primary has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring/50')}>
      <input type="radio" name={name} value={value} checked={checked} onChange={onSelect}
        className="absolute top-4 right-4 size-[18px] cursor-pointer appearance-none rounded-full border border-muted-foreground/50 bg-card outline-none checked:border-[5px] checked:border-primary" />
      <Body {...content} />
    </label>
  );
}

/** Misma tarjeta, para ir a otra pantalla. */
export function LinkCard({ href, ...content }: Content & { href: string }) {
  return (
    <Link href={href} className={cn(CARD, 'outline-none focus-visible:ring-2 focus-visible:ring-ring')}><Body {...content} /></Link>
  );
}
