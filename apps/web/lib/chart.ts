/** `25000` → `25 k` */
export const compactNumber = new Intl.NumberFormat('es-MX', { notation: 'compact', maximumFractionDigits: 1 });

/** Cortes redondos de un eje, de 0 a cubrir el máximo: 0, 5 mil, 10 mil… `minStep`: 1 para contar cosas enteras. */
export function axis(max: number, minStep = 0): number[] {
  const rough = max / 4 || 1;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step  = Math.max([1, 2, 2.5, 5, 10].map((factor) => factor * power).find((value) => value >= rough) ?? rough, minStep);
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, index) => index * step);
}

/** Cortes redondos que cubren de `min` a `max` sin partir de 0: 68, 70, 72… */
export function ticksBetween(min: number, max: number): number[] {
  const rough = (max - min) / 4 || 1;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step  = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((value) => value >= rough) ?? rough;
  // El redondeo evita restos binarios como 36.300000000000004
  const first = Math.floor(min / step + 1e-9), last = Math.ceil(max / step - 1e-9);
  return Array.from({ length: last - first + 1 }, (_, index) => Number(((first + index) * step).toFixed(6)));
}

/** Cortes de una escala cerrada de enteros, de extremo a extremo: 0, 2, 4… 10 */
export function scaleTicks(min: number, max: number): number[] {
  const span = max - min;
  const step = [1, 2, 5].find((value) => span % value === 0 && span / value <= 5) ?? span;
  return Array.from({ length: span / step + 1 }, (_, index) => min + index * step);
}
