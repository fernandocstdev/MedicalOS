'use client';

import { FileCheckIcon } from 'lucide-react';
import { useState } from 'react';
import { SignatureChip } from '@/components/document-list';
import { LinkFileForm } from '@/components/link-file-form';
import { Section } from '@/components/section';
import { Button } from '@/components/ui/button';
import { fileHref } from '@/lib/files';
import { setSignedFile } from '../actions';

interface Props {
  document:   { id: string; encounterId: string; patientId: string; canEdit: boolean };
  /** Nombre con que se guarda el archivo que se suba */
  fileName:   string;
  signed:     { id: string; name: string; detail: string } | null;
  /** Consentimientos firmados que ya están en la ficha o en la consulta, sin ligar */
  candidates: { id: string; name: string }[];
}

/** Versión firmada en papel de un consentimiento: subirla o usar una que ya se escaneó. */
export function SignedFile({ document, fileName, signed, candidates }: Props) {
  const [changing, setChanging] = useState(false);

  return (
    <Section title="Documento firmado" action={<SignatureChip status={signed ? 'SIGNED' : 'PENDING'} />}>
      <div className="flex flex-col gap-3.5">
        {signed ? (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 border-y py-2.5">
            <a href={fileHref(document.patientId, signed.id)} target="_blank" rel="noreferrer" className="flex min-w-0 items-start gap-2 underline-offset-3 hover:underline">
              <FileCheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
              <span className="min-w-0">
                <span className="block font-medium wrap-anywhere">{signed.name}</span>
                <span className="block text-xs text-muted-foreground tabular-nums">{signed.detail}</span>
              </span>
            </a>
            {document.canEdit && !changing && <Button type="button" variant="outline" onClick={() => setChanging(true)}>Cambiar archivo</Button>}
          </div>
        ) : <p className="text-muted-foreground">{document.canEdit ? 'Imprímelo, recaba las firmas y sube aquí el documento escaneado o una foto legible.' : 'Todavía no se sube el documento con las firmas.'}</p>}

        {document.canEdit && (!signed || changing) && (
          <div className="rounded-xl bg-muted p-4">
            <LinkFileForm patientId={document.patientId} encounterId={document.encounterId} submitLabel="Guardar documento firmado" candidates={candidates}
              describe={() => ({ category: 'CONSENT', name: fileName })} onCancel={changing ? () => setChanging(false) : undefined}
              link={async (fileId) => {
                const message = await setSignedFile(document.id, fileId);
                if (!message) setChanging(false);
                return message;
              }} />
          </div>
        )}
      </div>
    </Section>
  );
}
