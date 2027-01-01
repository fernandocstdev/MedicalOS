import { ProviderView } from '../../provider-detail';

export default async function ProviderPage(props: PageProps<'/agenda/medicos/[id]'>) {
  const { id } = await props.params;
  return <ProviderView id={id} />;
}
