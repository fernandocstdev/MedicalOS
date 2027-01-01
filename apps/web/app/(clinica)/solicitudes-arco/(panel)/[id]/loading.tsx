/** Mientras carga otra solicitud: que no se siga viendo la anterior. */
export default function LoadingArcoRequest() {
  return <div role="status" className="px-4 py-5 text-muted-foreground sm:px-6 md:px-8 md:py-7">Cargando la solicitud…</div>;
}
