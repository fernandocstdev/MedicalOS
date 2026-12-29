'use client';

import { useEffect, useRef, useState } from 'react';
import { minutesOfDay } from '@/lib/agenda';

interface Props {
  /** Hora del servidor al cargar: la primera pintura coincide con la del navegador */
  now:      string;
  timeZone: string;
  /** Rango visible, en minutos del día */
  start:    number;
  end:      number;
  pxPerMinute: number;
}

/** Línea de la hora actual en la columna de hoy. Avanza sola; al abrir, el calendario se desplaza hasta ella y hasta el día de hoy. */
export function NowLine({ now, timeZone, start, end, pxPerMinute }: Props) {
  const [iso, setIso] = useState(now);
  const line = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = setInterval(() => setIso(new Date().toISOString()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const scroller = line.current?.closest('[data-calendar-scroll]');
    if (!line.current || !scroller) return;
    // En pantallas angostas no cabe la semana: hoy queda junto a las horas (la primera celda del título)
    const today = scroller.querySelector<HTMLElement>('[data-today]');
    const hours = scroller.firstElementChild?.firstElementChild;
    if (today && hours) scroller.scrollLeft = today.offsetLeft - hours.clientWidth;
    const top = line.current.offsetTop;
    if (top > scroller.clientHeight * 0.6) scroller.scrollTop = top - scroller.clientHeight / 3;
  }, []);

  const minutes = minutesOfDay(iso, timeZone);
  if (minutes < start || minutes > end) return <div ref={line} hidden />;
  return (
    <div ref={line} aria-hidden className="pointer-events-none absolute inset-x-0 z-[5] h-px bg-brand" style={{ top: `${((minutes - start) * pxPerMinute) / 16}rem` }}>
      <span className="absolute -top-[3.5px] -left-1 size-2 rounded-full bg-brand" />
    </div>
  );
}
