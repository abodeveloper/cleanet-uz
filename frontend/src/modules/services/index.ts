export type { CatalogService, Service, ServiceTemplate, TemplateServiceInput } from './types/service.types';
export {
  createServiceSchema,
  serviceCategorySchema,
  updateServiceSchema,
  UNIT_TYPE_OPTIONS,
  FULFILLMENT_SCOPE_OPTIONS,
  ITEM_KIND_OPTIONS,
} from './schemas/service.schema';
export type {
  CreateServiceFormData,
  ServiceCategoryFormData,
  UpdateServiceFormData,
} from './schemas/service.schema';
export {
  useService,
  useCreateService,
  useServiceCatalog,
  useUpdateServiceCategory,
  useUpdateService,
  useDeleteService,
  useDeleteServiceCategory,
  useUpdateServicePrices,
  useServiceArchive,
  useRestoreService,
  useSetServiceActive,
  useServiceTemplates,
  useCreateFromTemplates,
} from './hooks/useServices';
export {
  useWashLines,
  useChangeWashLines,
  useSetDefaultPolicy,
  missingWashLineJobs,
  isSeparateLine,
  policyConflicts,
  jobColumns,
  type JobColumn,
  ALL_LINES,
  LOOSE_LINE,
  kindPath,
  lineTeam,
  lineWorkers,
  type LineTeamRow,
  type WashLine,
  type WashLinesOverview,
  type MultiJobPolicy,
} from './wash-lines';
export {
  filterServicesForFulfillment,
  catalogForFulfillment,
  catalogUnitPrice,
  serviceMatchesFulfillment,
  rateFieldsForScope,
} from './utils/fulfillment-scope';
export type {
  ServiceFulfillmentScope,
  OrderFulfillmentMode as ServiceOrderFulfillmentMode,
} from './utils/fulfillment-scope';
export { useServiceDescriptions, type ServiceDescriptionsSummary } from './hooks/useServiceDescriptions';
export * from './utils/service-addons';
export * from './utils/express-price';
export * from './utils/price-list';
export * from './utils/price-grid';
export * from './utils/service-categories';
export * from './utils/category-form';
export * from './utils/template-categories';
export * from './utils/template-rates';
export {
  usePlaceAreas,
  useChangePlaceAreas,
  areaSlotCount,
  intakeAreaItemNames,
  DEFAULT_AREA_ID,
  AREA_NOT_ASKED,
  type PlaceStage,
  type PlaceMode,
  type PlaceAreaRow,
  type PlaceAreaLayout,
  type PlaceAreasOverview,
} from './place-areas';
