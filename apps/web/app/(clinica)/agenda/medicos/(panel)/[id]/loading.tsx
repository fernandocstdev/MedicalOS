/** Mientras carga otro médico: que no se siga viendo el anterior. */
export default function LoadingProvider() {
  return <p role="status" className="text-muted-foreground">Cargando al médico…</p>;
}
