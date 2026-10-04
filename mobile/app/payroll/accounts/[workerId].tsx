import { Redirect, useLocalSearchParams, type Href } from 'expo-router';

/** Eski «Xodim hisobi» ekrani — endi xodim kartasining «Hisob» tabi. */
export default function EmployeeAccountRedirect() {
  const { workerId } = useLocalSearchParams<{ workerId: string }>();
  return <Redirect href={`/users/${workerId}?tab=account` as Href} />;
}
