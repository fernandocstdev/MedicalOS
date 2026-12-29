import { randomBytes } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma, PrismaClient } from '@medicalos/db';
import type { FormDefinition, FormField, PublishFormInput } from '@medicalos/validations';
import { baseFormOf, describeForm, FORM_NAME, isDuplicate, type FormStatus } from './encounter-forms';

/** El formulario de una especialidad, en la lista de Configuración. */
export interface FormSummaryDto {
  /** Id de la especialidad */
  id:           string;
  name:         string;
  confidential: boolean;
  /** Médicos activos que la ejercen: a quiénes les aparece */
  providers:    { firstName: string; lastName: string }[];
  status:       FormStatus;
  fieldCount:   number;
}

export interface FormDetailDto extends FormSummaryDto {
  /** La más reciente publicada; `0` si la clínica aún no tiene copia */
  version:    number;
  definition: FormDefinition | null;
  /** Hay uno de fábrica al que se puede volver */
  hasBase:    boolean;
}

const INCLUDE = {
  providers: { where: { user: { isActive: true } }, select: { user: { select: { firstName: true, lastName: true } } }, orderBy: { user: { lastName: 'asc' } } },
  forms:     { include: { versions: { orderBy: { version: 'desc' }, take: 1 } }, orderBy: { createdAt: 'asc' }, take: 1 },
} satisfies Prisma.SpecialtyInclude;
type SpecialtyRow = Prisma.SpecialtyGetPayload<{ include: typeof INCLUDE }>;

const asJson   = (definition: FormDefinition) => definition as unknown as Prisma.InputJsonObject;
const fieldsOf = ({ sections }: FormDefinition) => sections.flatMap(({ fields }) => fields);
const changed  = () => new ConflictException({ code: 'FORM_CHANGED', message: 'The form was published by someone else' });

/** Formularios por especialidad que administra la clínica (ADR 0007). Publicar crea una versión; nunca cambia una anterior. */
@Injectable()
export class FormsService {
  /** Primero las que alguien ejerce. */
  async list(db: PrismaClient): Promise<FormSummaryDto[]> {
    const rows = await db.specialty.findMany({ include: INCLUDE, orderBy: { name: 'asc' } });
    return rows.map((row) => toDetail(row))
      .sort((a, b) => Number(b.providers.length > 0) - Number(a.providers.length > 0))
      .map(({ version: _version, definition: _definition, hasBase: _hasBase, ...summary }) => summary);
  }

  async get(db: PrismaClient, id: string): Promise<FormDetailDto> {
    return toDetail(await this.find(db, id));
  }

  /** Publica lo editado. Aplica a las consultas que se abran después; publicar también lo vuelve a poner en uso. */
  async publish(db: PrismaClient, id: string, { version, definition }: PublishFormInput): Promise<FormDetailDto> {
    const specialty = await this.find(db, id);
    const base      = baseFormOf(specialty.searchName);
    const template  = specialty.forms[0];
    const latest    = template?.versions[0];
    // Si se editaba el de fábrica y mientras tanto una consulta lo copió, sigue siendo el mismo
    const justCopied = version === 0 && latest?.version === 1 && latest.baseVersion !== null;
    if ((latest?.version ?? 0) !== version && !justCopied) throw changed();

    const previous = template
      ? await db.formTemplateVersion.findMany({ where: { templateId: template.id }, select: { definition: true } })
      : [];
    const known = [...(base ? [base.definition] : []), ...previous.map((row) => row.definition as unknown as FormDefinition)].flatMap(fieldsOf);
    await this.save(db, specialty, { baseVersion: null, definition: withKeys(definition, known) });
    return this.get(db, id);
  }

  /** Vuelve al de fábrica, como versión nueva. Desde entonces recibe otra vez sus mejoras. */
  async restore(db: PrismaClient, id: string): Promise<FormDetailDto> {
    const specialty = await this.find(db, id);
    const base = baseFormOf(specialty.searchName);
    if (!base) throw new NotFoundException('This specialty has no base form');
    await this.save(db, specialty, { baseVersion: base.version, definition: base.definition });
    return this.get(db, id);
  }

  /** Dejar de usarlo: las consultas nuevas llevan solo la nota. No borra nada. */
  async setActive(db: PrismaClient, id: string, active: boolean): Promise<FormDetailDto> {
    const specialty = await this.find(db, id);
    const base = baseFormOf(specialty.searchName);
    const [template] = specialty.forms;
    if (template) await db.formTemplate.update({ where: { id: template.id }, data: { isActive: active } });
    else if (base) await this.save(db, specialty, { baseVersion: base.version, definition: base.definition }, active);
    else throw new NotFoundException('This specialty has no form');
    return this.get(db, id);
  }

  private async save(db: PrismaClient, { id, forms: [template] }: SpecialtyRow, form: { baseVersion: number | null; definition: FormDefinition }, isActive = true) {
    const version = { version: (template?.versions[0]?.version ?? 0) + 1, baseVersion: form.baseVersion, definition: asJson(form.definition) };
    try {
      if (template) await db.formTemplate.update({ where: { id: template.id }, data: { isActive, versions: { create: version } } });
      else await db.formTemplate.create({ data: { specialtyId: id, name: FORM_NAME, isActive, versions: { create: version } } });
    } catch (error) {
      // Alguien publicó ese número de versión a la vez
      if (isDuplicate(error)) throw changed();
      throw error;
    }
  }

  private async find(db: PrismaClient, id: string): Promise<SpecialtyRow> {
    const row = await db.specialty.findUnique({ where: { id }, include: INCLUDE });
    if (!row) throw new NotFoundException('Specialty not found');
    return row;
  }
}

function toDetail(row: SpecialtyRow): FormDetailDto {
  const base = baseFormOf(row.searchName);
  const form = describeForm(base, row.forms[0]);
  return {
    id: row.id, name: row.name, confidential: row.confidential, providers: row.providers.map(({ user }) => user),
    ...form, fieldCount: form.definition ? fieldsOf(form.definition).length : 0, hasBase: base !== undefined,
  };
}

/** Lo que no puede cambiar en una clave: la misma clave significa lo mismo en todas las versiones. */
const identity = (field: Pick<FormField, 'type'> & { unit?: string; min?: number; max?: number }) =>
  JSON.stringify([field.type, field.type === 'number' ? field.unit ?? null : null, field.type === 'scale' ? [field.min, field.max] : null]);

/** Da clave a los campos nuevos y rechaza reutilizar una anterior con otro tipo, unidad o escala. */
function withKeys(definition: PublishFormInput['definition'], known: FormField[]): FormDefinition {
  const identities = new Map(known.map((field) => [field.key, identity(field)]));
  const errors: { path: string; message: string }[] = [];
  const sections = definition.sections.map(({ title, fields }, s) => ({
    title,
    fields: fields.map((field, f): FormField => {
      // El prefijo evita que un campo de la clínica choque con uno futuro de fábrica
      if (field.key === undefined) return { ...field, key: `c_${randomBytes(8).toString('hex')}` };
      const path = `definition.sections.${s}.fields.${f}`;
      const before = identities.get(field.key);
      if (before === undefined) errors.push({ path: `${path}.key`, message: 'Campo desconocido' });
      else if (before !== identity(field)) errors.push({ path: `${path}.type`, message: 'El tipo, la unidad y la escala no cambian en un campo publicado: quítalo y agrega otro' });
      return { ...field, key: field.key };
    }),
  }));
  if (errors.length > 0) throw new BadRequestException({ message: 'Validation failed', errors });
  return { sections };
}
