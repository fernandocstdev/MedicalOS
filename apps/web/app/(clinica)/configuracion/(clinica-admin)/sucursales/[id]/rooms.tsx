'use client';

import { PlusIcon } from 'lucide-react';
import { useActionState, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import type { Room } from '@/lib/branches';
import { cn } from '@/lib/utils';
import { createRoom, updateRoom, type BranchFormState } from '../actions';

/** Consultorios de una sucursal: renombrar, desactivar o reactivar, y agregar nuevos. */
export function Rooms({ branchId, rooms }: { branchId: string; rooms: Room[] }) {
  const [state, formAction, pending] = useActionState<BranchFormState, FormData>(createRoom.bind(null, branchId), {});

  return (
    <div className="flex flex-col gap-4">
      {rooms.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Sin consultorios. Si los médicos no comparten espacio, no necesitas registrarlos.
        </p>
      ) : (
        <ul className="flex flex-col divide-y">
          {rooms.map((room) => <RoomRow key={`${room.id}-${room.name}-${room.isActive}`} branchId={branchId} room={room} />)}
        </ul>
      )}

      <form action={formAction} key={state.savedAt ?? JSON.stringify(state.values ?? {})} noValidate className="flex flex-col gap-2 border-t pt-4">
        <Field data-invalid={state.fieldErrors?.name ? true : undefined}>
          <FieldLabel htmlFor="room-name">Agregar consultorio</FieldLabel>
          <div className="flex gap-2">
            <Input id="room-name" name="name" maxLength={60} placeholder="Consultorio 1" defaultValue={state.values?.name ?? ''}
              aria-invalid={state.fieldErrors?.name ? true : undefined} className="sm:max-w-xs" />
            <Button type="submit" variant="outline" disabled={pending}><PlusIcon /> {pending ? 'Agregando…' : 'Agregar'}</Button>
          </div>
          {state.fieldErrors?.name && <FieldError>{state.fieldErrors.name}</FieldError>}
          {state.formError && <FieldError>{state.formError}</FieldError>}
        </Field>
      </form>
    </div>
  );
}

function RoomRow({ branchId, room }: { branchId: string; room: Room }) {
  const [name, setName] = useState(room.name);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const save = (patch: { name?: string; isActive?: boolean }) =>
    startTransition(async () => setError((await updateRoom(branchId, room.id, patch)).error));
  const renamed = name.trim() !== room.name;

  return (
    <li className="flex flex-col gap-1 py-2">
      <form className="flex flex-wrap items-center gap-2" onSubmit={(event) => { event.preventDefault(); if (renamed) save({ name }); }}>
        <Input value={name} maxLength={60} aria-label={`Nombre de ${room.name}`} onChange={(event) => setName(event.target.value)}
          aria-invalid={error ? true : undefined}
          className={cn('min-w-0 flex-1 sm:max-w-xs', !room.isActive && 'text-muted-foreground')} />
        {!room.isActive && <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">Inactivo</span>}
        <div className="ml-auto flex gap-1">
          {renamed && <Button type="submit" size="sm" disabled={pending}>Guardar</Button>}
          <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => save({ isActive: !room.isActive })}>
            {room.isActive ? 'Desactivar' : 'Reactivar'}
          </Button>
        </div>
      </form>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </li>
  );
}
