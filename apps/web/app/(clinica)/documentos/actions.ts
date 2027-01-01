'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { cancelDocumentSchema, issueDocumentSchema, signedFileSchema, studyResultSchema, type StudyResultInput } from '@medicalos/validations';
import { ApiError, apiSend, blockedMessage } from '@/lib/api-client';
import type { ClinicalDocument, DocumentBody } from '@/lib/documents';

const MESSAGES: Record<string, string> = {
  NOT_YOUR_ENCOUNTER: 'Solo el profesional que atiende puede hacer esto.',
  CONFIDENTIAL:       'La especialidad es confidencial: solo la ven sus profesionales.',
  BRANCH_REQUIRED:    'Elige la sucursal cuyo domicilio se imprime.',
  FILE_NOT_AVAILABLE: 'Ese archivo ya no se puede usar. Recarga la página y elige otro.',
  ALREADY_CANCELLED:  'El documento ya estaba cancelado. Recarga la página.',
  NOTHING_PENDING:    'La orden ya no espera resultados. Recarga la página.',
};

function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) throw error;
  const blocked = blockedMessage(error);
  if (blocked) return blocked;
  const code = (error.body as { code?: string } | undefined)?.code;
  if (code && MESSAGES[code]) return MESSAGES[code];
  if (error.status === 403) return 'Tu rol no puede hacer esto.';
  if (error.status === 404) return 'Ya no existe. Recarga la página.';
  if (error.status === 400) return 'Revisa los datos.';
  throw error;
}

function refresh(document: ClinicalDocument) {
  revalidatePath(`/consultas/${document.encounterId}`);
  revalidatePath(`/pacientes/${document.patientId}`);
  revalidatePath(`/documentos/${document.id}`);
  if (document.type === 'STUDY_ORDER') revalidatePath('/estudios', 'layout');
}

export interface IssueResult {
  error: string;
  /** Por campo: `items.0.dose`, `body` */
  fieldErrors?: Record<string, string>;
}

/** Emite el documento y va a su versión para imprimir. */
export async function issueDocument(encounterId: string, input: DocumentBody & { branchId?: string }): Promise<IssueResult> {
  const parsed = issueDocumentSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const { path, message } of parsed.error.issues) fieldErrors[(path[0] === 'content' ? path.slice(1) : path).join('.')] ??= message;
    return { error: fieldErrors.items ?? 'Revisa los campos marcados.', fieldErrors };
  }
  let document: ClinicalDocument;
  try {
    document = await apiSend<ClinicalDocument>('POST', `/encounters/${encodeURIComponent(encounterId)}/documents`, parsed.data);
  } catch (error) {
    return { error: errorMessage(error) };
  }
  refresh(document);
  redirect(`/documentos/${document.id}`);
}

/** Liga el archivo firmado a su consentimiento. Devuelve un mensaje si falla. */
export async function setSignedFile(id: string, fileId: string): Promise<string | null> {
  const parsed = signedFileSchema.safeParse({ fileId });
  if (!parsed.success) return 'Elige un archivo';
  try {
    refresh(await apiSend<ClinicalDocument>('PUT', `/documents/${encodeURIComponent(id)}/signed-file`, parsed.data));
  } catch (error) {
    return errorMessage(error);
  }
  return null;
}

/** Cambia el seguimiento de una orden de estudios. Devuelve un mensaje si falla. */
async function followUp(method: 'POST' | 'PUT' | 'DELETE', id: string, path: string, body?: object): Promise<string | null> {
  try {
    refresh(await apiSend<ClinicalDocument>(method, `/documents/${encodeURIComponent(id)}/${path}`, body));
  } catch (error) {
    return errorMessage(error);
  }
  return null;
}

export async function addResult(id: string, input: StudyResultInput): Promise<string | null> {
  const parsed = studyResultSchema.safeParse(input);
  return parsed.success ? followUp('POST', id, 'results', parsed.data) : parsed.error.issues[0].message;
}

export async function removeResult(id: string, fileId: string): Promise<string | null> {
  return followUp('DELETE', id, `results/${encodeURIComponent(fileId)}`);
}

export async function closeStudies(id: string, reason: string): Promise<string | null> {
  const parsed = cancelDocumentSchema.safeParse({ reason });
  return parsed.success ? followUp('PUT', id, 'closure', parsed.data) : parsed.error.issues[0].message;
}

export async function reopenStudies(id: string): Promise<string | null> {
  return followUp('DELETE', id, 'closure');
}

/** Devuelve un mensaje si falla. */
export async function cancelDocument(id: string, reason: string): Promise<string | null> {
  const parsed = cancelDocumentSchema.safeParse({ reason });
  if (!parsed.success) return parsed.error.issues[0].message;
  try {
    refresh(await apiSend<ClinicalDocument>('POST', `/documents/${encodeURIComponent(id)}/cancellation`, parsed.data));
  } catch (error) {
    return errorMessage(error);
  }
  return null;
}
