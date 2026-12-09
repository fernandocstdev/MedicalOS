/** Portal de una clínica: `http://localhost:3000` + `demo` → `http://demo.localhost:3000/<path>`. */
export function tenantPortalUrl(appUrl: string, slug: string, path = '/'): string {
  const url = new URL(path, appUrl);
  url.hostname = `${slug}.${url.hostname}`;
  return url.toString();
}
