import { Redirect, type Href } from 'expo-router';

/** Eski «Jarimalarim» — jarimalar endi «Hisobim» ko'chirmasida, «Jarima» filtri bilan. */
export default function MyPenaltiesRedirect() {
  return <Redirect href={'/my-account?filter=penalty' as Href} />;
}
