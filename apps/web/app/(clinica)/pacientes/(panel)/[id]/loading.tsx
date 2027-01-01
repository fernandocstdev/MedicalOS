/** Mientras carga otra ficha o uno de sus historiales: que no se siga viendo la del paciente anterior. */
export default function LoadingPatient() {
  return (
    <div role="status" className="mx-auto w-full max-w-170 px-4 py-5 text-muted-foreground sm:px-6 md:px-8 md:py-7 xl:px-0 xl:py-8">
      Cargando…
    </div>
  );
}
