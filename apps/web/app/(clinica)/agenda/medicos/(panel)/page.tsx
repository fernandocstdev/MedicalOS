import { ProviderView } from '../provider-detail';
import { getProviders } from '../providers';

/** El primer médico. En pantallas angostas solo se ve la lista (`ProvidersPanel`). */
export default async function ProvidersPage() {
  const [first] = await getProviders();
  return first ? <ProviderView id={first.id} /> : null;
}
