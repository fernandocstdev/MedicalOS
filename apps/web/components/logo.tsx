import { useId } from 'react';
import { cn } from '@/lib/utils';

/**
 * Marca de Medical OS. Es la única definición (el ícono de la pestaña, `app/icon.svg`, repite el símbolo): el símbolo,
 * el nombre y los dos juntos. Los azules son del logo, no de la interfaz; "Medical" se aclara en modo oscuro (`--logo`).
 */
const BLUE = '#0080FF';
const CYAN = '#00DCEE';

/** El símbolo solo; decorativo, porque siempre acompaña al nombre. */
export function LogoMark({ className }: { className?: string }) {
  const gradient = useId();
  return (
    <svg aria-hidden viewBox="146 294 381 381" fill="none" strokeWidth="33" className={cn('size-9 shrink-0', className)}>
      <linearGradient id={gradient} gradientUnits="userSpaceOnUse" x1="285" y1="539" x2="410" y2="436">
        <stop stopColor={BLUE} /><stop offset="1" stopColor={CYAN} />
      </linearGradient>
      <path stroke={CYAN} d="M452 429h6a50 55 0 0 1 0 110h-59v54a33 33 0 0 1-33 33h-54a33 33 0 0 1-33-33v-23.5" />
      <path stroke={BLUE} d="M399 407.5V376a33 33 0 0 0-33-33h-54a33 33 0 0 0-33 33v53h-63a50 55 0 0 0 0 110h64" />
      <path stroke={`url(#${gradient})`} d="M277 539c23 0 37-9 55-25l66-60c18-16 32-25 55-25" />
      <path fill={BLUE} stroke="none" d="M382.5 407h33c-12 4-21 11-29.5 18.5q-3.5 2-3.5-1.5z" />
    </svg>
  );
}

/** El nombre, con las letras del logo. El tamaño se da con el alto (`h-4`). */
export function Wordmark({ className }: { className?: string }) {
  return (
    <svg role="img" aria-label="Medical OS" viewBox="591 392 1094 171" fill="none" className={cn('h-4 w-auto shrink-0 text-logo', className)}>
      <g fill="currentColor">
        <path stroke="currentColor" strokeWidth="5" strokeLinejoin="round" d="M594.5 555.5v-150h26l51 88 51-88h26v150h-21v-113l-46 84h-20l-46-84v113z" />
        <path d="M788 488h80v20h-80z" />
        <rect x="984" y="397" width="26.5" height="161" rx="3" />
        <rect x="1030" y="441" width="26.5" height="117" rx="3" />
        <circle cx="1043.5" cy="410.5" r="17" />
        <rect x="1282" y="441" width="26" height="117" rx="3" />
        <rect x="1327" y="397" width="26.5" height="161" rx="3" />
      </g>
      <g stroke="currentColor" strokeWidth="25">
        <path d="M866.7 508a45.5 49.5 0 1 0-7 19.5" />
        <ellipse cx="947" cy="499.5" rx="46" ry="49.5" />
        <path d="M1173 470a49.5 49.5 0 1 0 0 59" />
        <ellipse cx="1245" cy="499.5" rx="46" ry="49.5" />
      </g>
      <g stroke={BLUE} strokeWidth="27.5">
        <ellipse cx="1485.5" cy="479.5" rx="66.5" ry="67.75" />
        <path d="M1667.5 428.5C1657 417 1643 411.5 1627 411.5c-24 0-39 13.5-39 32 0 18.5 12 25.5 39 32.5 29 7.5 43 15 43 37 0 21-18 34.5-43 34.5-20 0-35-7.5-48-23" />
      </g>
    </svg>
  );
}

/** Símbolo y nombre. */
export function Logo({ className }: { className?: string }) {
  return <span className={cn('flex items-center gap-2', className)}><LogoMark /><Wordmark /></span>;
}
