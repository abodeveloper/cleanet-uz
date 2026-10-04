import { Redirect, type Href } from 'expo-router';

/** Eski «Ish haqim» — pul endi bitta sahifada: «Hisobim». */
export default function MyPayRedirect() {
  return <Redirect href={'/my-account' as Href} />;
}
