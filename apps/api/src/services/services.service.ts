import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type PrismaClient } from '@medicalos/db';
import type { CreateServiceInput, UpdateServiceInput } from '@medicalos/validations';

export interface ServiceDto {
  id:              string;
  name:            string;
  description:     string | null;
  durationMinutes: number;
  /** Pesos con 2 decimales, como texto para no perder centavos (`"600.00"`) */
  price:           string;
  isActive:        boolean;
  /** Médicos que lo ofrecen */
  providerIds:     string[];
}

const WITH_PROVIDERS = { providers: { select: { providerId: true } } } satisfies Prisma.ServiceInclude;
type ServiceWithProviders = Prisma.ServiceGetPayload<{ include: typeof WITH_PROVIDERS }>;

const nameTaken = () => new ConflictException({ code: 'NAME_TAKEN', message: 'Name already in use' });

@Injectable()
export class ServicesService {
  /** Todo el catálogo (activos primero); la agenda filtra los activos del médico. */
  async list(db: PrismaClient): Promise<ServiceDto[]> {
    const services = await db.service.findMany({ include: WITH_PROVIDERS, orderBy: [{ isActive: 'desc' }, { name: 'asc' }] });
    return services.map(toDto);
  }

  async create(db: PrismaClient, input: CreateServiceInput): Promise<ServiceDto> {
    await Promise.all([assertNameFree(db, input.name), assertProviders(db, input.providerIds)]);
    const service = await withNameCheck(() => db.service.create({
      data: {
        name:            input.name,
        description:     input.description ?? null,
        durationMinutes: input.durationMinutes,
        price:           toDecimal(input.price),
        providers:       { create: input.providerIds.map((providerId) => ({ providerId })) },
      },
      include: WITH_PROVIDERS,
    }));
    return toDto(service);
  }

  /** Editar datos, desactivar o reemplazar la lista de médicos. Las citas ya agendadas no cambian. */
  async update(db: PrismaClient, id: string, input: UpdateServiceInput): Promise<ServiceDto> {
    const current = await db.service.findUnique({ where: { id }, select: { id: true } });
    if (!current) throw new NotFoundException('Service not found');
    await Promise.all([
      input.name !== undefined ? assertNameFree(db, input.name, id) : undefined,
      input.providerIds !== undefined ? assertProviders(db, input.providerIds) : undefined,
    ]);

    const { providerIds, price, ...fields } = input;
    const service = await withNameCheck(() => db.service.update({
      where: { id },
      data:  {
        ...fields,
        ...(price !== undefined ? { price: toDecimal(price) } : {}),
        ...(providerIds !== undefined
          ? { providers: { deleteMany: {}, create: providerIds.map((providerId) => ({ providerId })) } }
          : {}),
      },
      include: WITH_PROVIDERS,
    }));
    return toDto(service);
  }
}

/**
 * Servicio con el que se agenda o se calcula la disponibilidad: debe estar activo y ofrecerlo el médico.
 * Si no, 400 sobre el campo `serviceId`.
 */
export async function serviceForProvider(db: PrismaClient, providerId: string, serviceId: string) {
  const service = await db.service.findFirst({
    where:  { id: serviceId, isActive: true, providers: { some: { providerId } } },
    select: { id: true, durationMinutes: true },
  });
  if (!service) {
    throw new BadRequestException({
      message: 'Service not offered by provider',
      errors:  [{ path: 'serviceId', message: 'El médico no ofrece este servicio' }],
    });
  }
  return service;
}

/** "Limpieza" y "limpieza" son el mismo nombre; el índice único de la base solo distingue el texto exacto. */
async function assertNameFree(db: PrismaClient, name: string, exceptId?: string) {
  const existing = await db.service.findFirst({
    where:  { name: { equals: name, mode: 'insensitive' }, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { id: true },
  });
  if (existing) throw nameTaken();
}

async function assertProviders(db: PrismaClient, providerIds: string[]) {
  if (providerIds.length === 0) return;
  const found = await db.provider.count({ where: { id: { in: providerIds } } });
  if (found !== providerIds.length) {
    throw new BadRequestException({
      message: 'Unknown provider',
      errors:  [{ path: 'providerIds', message: 'Uno de los médicos ya no existe' }],
    });
  }
}

async function withNameCheck<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw nameTaken();
    throw error;
  }
}

const toDecimal = (price: number) => new Prisma.Decimal(price.toFixed(2));

function toDto(service: ServiceWithProviders): ServiceDto {
  return {
    id:              service.id,
    name:            service.name,
    description:     service.description,
    durationMinutes: service.durationMinutes,
    price:           service.price.toFixed(2),
    isActive:        service.isActive,
    providerIds:     service.providers.map((item) => item.providerId).sort(),
  };
}
