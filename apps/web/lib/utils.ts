export { cn } from "cn"

/** Letra del círculo sin fotografía: la primera del texto, para que sea la misma con la que empieza el renglón. */
export const initialOf = (name: string) => /\p{L}/u.exec(name)?.[0] ?? '?';
