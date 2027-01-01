export { cn } from "cn"

/** Para buscar sin acentos ni mayúsculas: "Cédula" → "cedula" */
export const searchText = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
