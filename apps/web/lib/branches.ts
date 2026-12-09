import type { Place } from './agenda';

export interface Room { id: string; name: string; isActive: boolean }

export interface Branch {
  id:       string;
  name:     string;
  address:  string | null;
  phone:    string | null;
  isActive: boolean;
  rooms:    Room[];
}

/** Sucursales activas con solo sus consultorios activos: lo que se puede elegir al armar horarios. */
export const activeBranches = (branches: Branch[]): Branch[] =>
  branches.filter((branch) => branch.isActive).map((branch) => ({ ...branch, rooms: branch.rooms.filter((room) => room.isActive) }));

/**
 * La clínica usa sucursales o consultorios: más de una sucursal, o consultorios dados de alta.
 * Si no, la interfaz no muestra nada de lugares (consultorio de un solo médico).
 */
export const usesPlaces = (branches: Branch[]) =>
  branches.length > 1 || branches.some((branch) => branch.rooms.length > 0);

/**
 * `Norte · Consultorio 2`. Con una sola sucursal se omite su nombre (`Consultorio 2`);
 * sin consultorio queda solo la sucursal, o `Sin consultorio asignado` si es la única.
 */
export function placeLabel(branches: Branch[], place: Place): string {
  const branch = branches.find((item) => item.id === place.branchId);
  const room   = branch?.rooms.find((item) => item.id === place.roomId);
  const parts  = [branches.length > 1 ? branch?.name : undefined, room?.name].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : 'Sin consultorio asignado';
}

/** Llave estable de un lugar, para agrupar. */
export const placeKey = (place: Place) => `${place.branchId}:${place.roomId ?? ''}`;
