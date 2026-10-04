import { Navigate } from 'react-router-dom';

/** Eski xatcho'plar uchun — shaxsiy pul sahifasi endi «Hisobim». */
export function MyReportsPage() {
  return <Navigate to="/my-account" replace />;
}
