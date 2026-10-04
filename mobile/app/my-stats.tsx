import { Redirect, type Href } from 'expo-router';

/** Eski «Ish statistikasi» — endi «Natijalarim → Statistika». */
export default function MyStatsRedirect() {
  return <Redirect href={'/my-work?view=stats' as Href} />;
}
