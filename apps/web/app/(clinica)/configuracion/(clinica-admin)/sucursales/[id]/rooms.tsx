'use client';

import { PencilIcon, PlusIcon } from 'lucide-react';
import { useState, useTransition } from 'react';
import { Section } from '@/components/section';
import { Button } from '@/components/ui/button';
import type { Room } from '@/lib/branches';
import { NameEditor } from '../../../name-editor';
import { InactiveChip } from '../../../settings-parts';
import { createRoom, updateRoom } from '../actions';

const MAX_LENGTH = 60;

/** Consultorios de una sucursal: agregar, renombrar, desactivar o reactivar. */
export function Rooms({ branchId, rooms }: { branchId: string; rooms: Room[] }) {
  const [adding, setAdding] = useState(false);

  return (
    <Section title="Consultorios" className="border-t pt-5"
      action={!adding && <Button id="add-room" type="button" variant="outline" size="sm" onClick={() => setAdding(true)}><PlusIcon /> Agregar consultorio</Button>}>
      <p className="max-w-prose text-muted-foreground">
        {rooms.length === 0
          ? 'Si los médicos no comparten espacio, no necesitas registrarlos.'
          : 'Se eligen en cada turno del horario de un médico. Dos médicos no pueden ocupar el mismo a la misma hora.'}
      </p>
      {adding && (
        <div className="pt-3 pb-1">
          <NameEditor label="Nombre del consultorio" maxLength={MAX_LENGTH} placeholder="Consultorio 1" submit="Agregar"
            onSave={(name) => createRoom(branchId, name)} onClose={() => setAdding(false)} returnTo="add-room" />
        </div>
      )}
      <ul className="divide-y divide-border/60 empty:hidden">
        {rooms.map((room) => <RoomRow key={room.id} branchId={branchId} room={room} />)}
      </ul>
    </Section>
  );
}

function RoomRow({ branchId, room }: { branchId: string; room: Room }) {
  const [editing, setEditing] = useState(false);
  const [error, setError]     = useState<string>();
  const [pending, startTransition] = useTransition();
  const toggle = () => startTransition(async () => setError((await updateRoom(branchId, room.id, { isActive: !room.isActive })).error));

  return (
    <li className="flex min-h-12.5 flex-col justify-center py-1.5">
      {editing ? (
        <NameEditor label={`Nombre de ${room.name}`} initial={room.name} maxLength={MAX_LENGTH} submit="Guardar"
          onSave={(name) => updateRoom(branchId, room.id, { name })} onClose={() => setEditing(false)} returnTo={`rename-${room.id}`} />
      ) : (
        <div className="flex items-center gap-1">
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-medium wrap-anywhere">{room.name}</span>
            {!room.isActive && <InactiveChip>Inactivo</InactiveChip>}
          </span>
          <Button id={`rename-${room.id}`} type="button" variant="ghost" size="icon" aria-label={`Cambiar nombre de ${room.name}`} title="Cambiar nombre" disabled={pending} onClick={() => setEditing(true)}><PencilIcon strokeWidth={1.75} /></Button>
          <Button type="button" variant="ghost" size="sm" aria-label={`${room.isActive ? 'Desactivar' : 'Reactivar'} ${room.name}`} disabled={pending} onClick={toggle}>{room.isActive ? 'Desactivar' : 'Reactivar'}</Button>
        </div>
      )}
      {error && !editing && <p role="alert" className="text-destructive">{error}</p>}
    </li>
  );
}
