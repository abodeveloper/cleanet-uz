import { Redirect, type Href } from 'expo-router';

/** Eski yo‘l — yuvish bo‘limiga yo‘naltiriladi. */
export default function WorkshopLocationsRedirect() {
  return <Redirect href={'/workshop/wash' as Href} />;
}
