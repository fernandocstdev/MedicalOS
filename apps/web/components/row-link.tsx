import Link from 'next/link';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/**
 * Nombre de una fila que se abre al hacer clic en cualquier parte de ella. Su celda lleva `relative` y la tabla va
 * dentro de un `@container`: 100cqw es su ancho. Lo que deba poder seleccionarse también lleva `relative`.
 */
export function RowLink({ className, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link {...props}
      className={cn('font-medium outline-none after:absolute after:inset-y-0 after:left-0 after:w-[100cqw] after:rounded-lg after:transition-colors after:duration-150 hover:after:bg-foreground/4 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset', className)} />
  );
}
