import { XIcon } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

/** Filtros aplicados a una lista; cada uno se quita con un clic. */
export function FilterChips({ items, clearHref }: { items: { label: string; href: string }[]; clearHref: string }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      {items.map(({ label, href }) => (
        <Link key={label} href={href} aria-label={`Quitar filtro: ${label}`}
          className="flex h-8 max-w-full items-center gap-1.5 rounded-lg bg-secondary pr-2 pl-3 text-[13px] font-medium text-accent-foreground transition-opacity duration-150 outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring">
          <span className="truncate">{label}</span>
          <XIcon aria-hidden className="size-3.5 shrink-0" strokeWidth={1.75} />
        </Link>
      ))}
      <Button asChild variant="ghost" size="sm"><Link href={clearHref}>Quitar filtros</Link></Button>
    </div>
  );
}
