export { cn } from "cn"

/** Para buscar sin acentos ni mayúsculas: "Cédula" → "cedula" */
export const searchText = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Letra del círculo sin fotografía: la primera del texto, para que sea la misma con la que empieza el renglón. */
export const initialOf = (name: string) => /\p{L}/u.exec(name)?.[0] ?? '?';
