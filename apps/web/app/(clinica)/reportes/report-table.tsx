import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

/** Tabla de un reporte: la primera columna es texto y las demás, cifras. */
export function ReportTable({ head, rows, empty = 'Sin datos en el periodo.' }: { head: string[]; rows: (string | number)[][]; empty?: string }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <Table>
      <TableHeader>
        <TableRow>{head.map((label, index) => <TableHead key={label} className={index > 0 ? 'text-right' : undefined}>{label}</TableHead>)}</TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row, i) => (
          <TableRow key={i}>{row.map((value, index) => <TableCell key={index} className={index > 0 ? 'text-right tabular-nums' : 'whitespace-normal'}>{value}</TableCell>)}</TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
