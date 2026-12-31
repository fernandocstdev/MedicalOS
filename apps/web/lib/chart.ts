/** Cortes redondos que cubren de `min` a `max` sin partir de 0: 68, 70, 72… `whole`: solo enteros, para lo que se cuenta. */
export function ticksBetween(min: number, max: number, { parts = 4, whole = false } = {}): number[] {
  const rough = (max - min) / parts || 1;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step  = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((value) => value >= rough && (!whole || Number.isInteger(value))) ?? rough;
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
