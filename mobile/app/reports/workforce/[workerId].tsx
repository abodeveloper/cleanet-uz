import { Redirect, useLocalSearchParams, type Href } from 'expo-router';

/** Eski «Xodim statistikasi» ekrani — endi xodim kartasining «Natijalar» tabi. */
export default function WorkerDetailRedirect() {
  const { workerId } = useLocalSearchParams<{ workerId: string }>();
  return <Redirect href={`/users/${workerId}?tab=results` as Href} />;
}
