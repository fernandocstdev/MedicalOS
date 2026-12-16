import type { FileContentType } from '@medicalos/types';

const startsWith = (head: Buffer, bytes: number[] | string, offset = 0) => {
  const expected = Buffer.from(bytes as string);
  return head.subarray(offset, offset + expected.length).equals(expected);
};

/** Formato real según los primeros bytes: ni la extensión ni el tipo que declara el navegador son de fiar. */
export function detectContentType(head: Buffer): FileContentType | null {
  if (startsWith(head, '%PDF-')) return 'application/pdf';
  if (startsWith(head, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (startsWith(head, 'RIFF') && startsWith(head, 'WEBP', 8)) return 'image/webp';
  return null;
}
