import { describe, expect, it } from 'vitest';
import { ALL_TEETH, canRecord, isDentalSpecialty, supersedes, surfaceLabel, TEETH, toothName, type ToothMark } from '@medicalos/types';
import { createDentalEntrySchema } from './dental';

const mark = (condition: ToothMark['condition'], status: ToothMark['status'] = 'EXISTING', surface: ToothMark['surface'] = null): ToothMark => ({ condition, status, surface });

describe('piezas', () => {
  it('van en notación FDI y en el orden en que se ven', () => {
    expect(TEETH.PERMANENT.upper).toEqual([18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28]);
    expect(TEETH.PRIMARY.lower).toEqual([85, 84, 83, 82, 81, 71, 72, 73, 74, 75]);
    expect(new Set(ALL_TEETH).size).toBe(52);
  });

  it('tienen nombre y sus superficies cambian según la pieza', () => {
    expect(toothName(16)).toBe('primer molar superior derecho');
    expect(toothName(74)).toBe('primer molar inferior izquierdo temporal');
    expect([surfaceLabel('OCCLUSAL', 16), surfaceLabel('OCCLUSAL', 11), surfaceLabel('LINGUAL', 16), surfaceLabel('LINGUAL', 46)]).toEqual(['Oclusal', 'Incisal', 'Palatina', 'Lingual']);
  });
});

describe('supersedes', () => {
  it.each([
    ['la obturación resuelve la caries de su superficie', mark('RESTORATION', 'DONE', 'MESIAL'), mark('CARIES', 'EXISTING', 'MESIAL'), true],
    ['no la de otra', mark('RESTORATION', 'DONE', 'MESIAL'), mark('CARIES', 'EXISTING', 'DISTAL'), false],
    ['planearla no la resuelve', mark('RESTORATION', 'PLANNED', 'MESIAL'), mark('CARIES', 'EXISTING', 'MESIAL'), false],
    ['hacer lo planeado lo cumple', mark('ENDODONTICS', 'DONE'), mark('ENDODONTICS', 'PLANNED'), true],
    ['la corona cubre lo de la pieza', mark('CROWN', 'DONE'), mark('RESTORATION', 'EXISTING', 'OCCLUSAL'), true],
    ['pero no quita la endodoncia', mark('CROWN', 'DONE'), mark('ENDODONTICS'), false],
    ['la extracción quita lo que había', mark('EXTRACTION', 'DONE'), mark('CROWN'), true],
    ['y lo planeado en esa pieza', mark('EXTRACTION', 'DONE'), mark('ENDODONTICS', 'PLANNED'), true],
    ['pero no el implante por hacer', mark('EXTRACTION', 'DONE'), mark('IMPLANT', 'PLANNED'), false],
    ['el implante ocupa el lugar de la ausente', mark('IMPLANT', 'DONE'), mark('ABSENT'), true],
    ['y conserva la corona por hacer', mark('IMPLANT', 'DONE'), mark('CROWN', 'PLANNED'), false],
    ['el póntico no quita la ausencia', mark('PONTIC', 'DONE'), mark('ABSENT'), false],
    ['una caries en la pieza dice que ya erupcionó', mark('CARIES', 'EXISTING', 'OCCLUSAL'), mark('UNERUPTED'), true],
    ['una caries nueva no quita la obturación', mark('CARIES', 'EXISTING', 'OCCLUSAL'), mark('RESTORATION', 'EXISTING', 'OCCLUSAL'), false],
  ])('%s', (_, next, current, expected) => {
    expect(supersedes(next, current)).toBe(expected);
  });
});

describe('canRecord', () => {
  it('en una pieza ausente solo va lo que la reemplaza', () => {
    for (const gone of [mark('ABSENT'), mark('EXTRACTION', 'DONE')]) {
      expect(canRecord(mark('CARIES'), [gone])).toBe(false);
      expect(canRecord(mark('IMPLANT', 'PLANNED'), [gone])).toBe(true);
      expect(canRecord(mark('CROWN', 'PLANNED'), [gone])).toBe(true);
      expect(canRecord(mark('CROWN', 'DONE'), [gone])).toBe(false);
    }
    expect(canRecord(mark('CARIES'), [mark('EXTRACTION', 'PLANNED')])).toBe(true);
  });

  it('sobre un implante no hay caries ni endodoncia', () => {
    expect(canRecord(mark('CARIES'), [mark('IMPLANT')])).toBe(false);
    expect(canRecord(mark('CROWN', 'DONE'), [mark('IMPLANT')])).toBe(true);
    expect(canRecord(mark('CARIES'), [mark('IMPLANT', 'PLANNED')])).toBe(true);
  });
});

describe('createDentalEntrySchema', () => {
  const issues = (value: object) => createDentalEntrySchema.safeParse({ teeth: [16], condition: 'CARIES', status: 'EXISTING', surfaces: ['MESIAL'], ...value })
    .error?.issues.map(({ path }) => path.join('.'));

  it('exige superficie solo donde aplica, y un estado posible', () => {
    expect(issues({})).toBeUndefined();
    expect(issues({ surfaces: [] })).toEqual(['surfaces']);
    expect(issues({ condition: 'CROWN' })).toEqual(['surfaces']);
    expect(issues({ status: 'PLANNED' })).toEqual(['status']);
    expect(issues({ condition: 'EXTRACTION', surfaces: [] })).toEqual(['status']);
  });

  it('rechaza piezas que no existen o repetidas', () => {
    for (const teeth of [[], [19], [56], [90], [16, 16]]) expect(issues({ teeth })?.[0]).toMatch(/^teeth/);
  });
});

it('isDentalSpecialty reconoce odontología y sus ramas', () => {
  for (const name of ['Odontología', 'dentista', 'Ortodoncia', 'Endodoncia', 'Odontopediatría', 'Cirugía maxilofacial']) expect(isDentalSpecialty(name)).toBe(true);
  for (const name of ['Pediatría', 'Medicina general', 'Ortopedia', 'Endocrinología', 'Psicología']) expect(isDentalSpecialty(name)).toBe(false);
});
