'use client';

import { FileCheckIcon } from 'lucide-react';
import { useState } from 'react';
import { SignatureChip } from '@/components/document-list';
import { LinkFileForm } from '@/components/link-file-form';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
export function SignedFileCard({ document, fileName, signed, candidates }: Props) {
  const [changing, setChanging] = useState(false);

  return (
    <Card className="mb-4 print:hidden">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle>Documento firmado</CardTitle>
        <SignatureChip status={signed ? 'SIGNED' : 'PENDING'} />
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        {signed ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <a href={fileHref(document.patientId, signed.id)} target="_blank" rel="noreferrer" className="flex min-w-0 items-start gap-2 hover:underline">
              <FileCheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
              <span className="min-w-0">
                <span className="block font-medium wrap-anywhere">{signed.name}</span>
                <span className="block text-muted-foreground">{signed.detail}</span>
              </span>
            </a>
            {document.canEdit && !changing && <Button type="button" variant="outline" size="sm" onClick={() => setChanging(true)}>Cambiar archivo</Button>}
          </div>
        ) : <p className="text-muted-foreground">Imprímelo, recaba las firmas y sube aquí el documento escaneado o una foto legible.</p>}

        {document.canEdit && (!signed || changing) && (
          <LinkFileForm patientId={document.patientId} encounterId={document.encounterId} submitLabel="Guardar documento firmado" candidates={candidates}
            describe={() => ({ category: 'CONSENT', name: fileName })} onCancel={changing ? () => setChanging(false) : undefined}
            link={async (fileId) => {
              const message = await setSignedFile(document.id, fileId);
              if (!message) setChanging(false);
              return message;
            }} />
        )}
      </CardContent>
    </Card>
  );
}
