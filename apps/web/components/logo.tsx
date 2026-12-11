import { cn } from '@/lib/utils';

/**
 * Marca de MedicalOS. Es la única definición: para poner el logo definitivo se cambia aquí (y en `app/icon.svg`,
 * el ícono de la pestaña).
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground', className)}>M</span>
  );
}
