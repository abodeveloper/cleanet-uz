export type { Customer, Debtor, DebtorsSummary } from './types/customer.types';
export { customersApi } from './api/customers.api';
export {
  CUSTOMER_SEGMENTS,
  CUSTOMER_SOURCES,
  DEFAULT_CUSTOMER_FORM_VALUES,
  customerToFormValues,
} from './constants';
export {
  createCustomerSchema,
  updateCustomerSchema,
} from './schemas/customer.schema';
export type {
  CreateCustomerFormData,
  UpdateCustomerFormData,
} from './schemas/customer.schema';
export {
  useCustomer,
  useCustomerLocationHistory,
  useCustomerDebtDueHistory,
  useCreateCustomer,
  useUpdateCustomer,
  useUpdateCustomerLocation,
  useDeleteCustomer,
  useDebtorsSummary,
  useUpdateDebtDue,
} from './hooks/useCustomers';
