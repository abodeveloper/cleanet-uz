export * from './types';
export { driverTrackingApi } from './api/driver-tracking.api';
export { spreadOffsets, type ScreenPoint } from './utils/map-spread';
export {
  useAssignVehicleDriver,
  useMyVehicle,
  usePickMyVehicle,
  useReleaseMyVehicle,
  useDriversLive,
  useDriverMyMap,
  useDriverDayHistory,
  useArchiveVehicle,
  useArchivedVehicles,
  useRestoreVehicle,
  useSaveVehicle,
  useVehicleDayHistory,
  usePlaceNames,
  useNearestFree,
  useVehicleEngineCommand,
  useOrderVisits,
  useMarkArrived,
  useVehicles,
  useVehicleTrackerSetup,
  useVehicleRules,
  useVehicleReport,
  useSaveVehicleRules,
  useVehicleZones,
  useSaveVehicleZone,
  useRemoveVehicleZone,
  useRequestMyVehicle,
  useCancelVehicleRequest,
  useDecideVehicleRequest,
  useVehicleRequests,
  useUpdateVehicleDefaults,
} from './hooks/useDriverTracking';
export {
  DRIVER_LIVE_FRESH_MS,
  driverMapState,
  minutesSince,
  sortDriversForMap,
  type DriverMapState,
} from './utils/driver-freshness';
export {
  TRACKER_CONNECT_GRACE_MS,
  VEHICLE_MOVING_KMH,
  sinoTrackCommands,
  vehicleMapState,
  vehicleSpeedKmh,
  type VehicleMapState,
  type VehicleState,
} from './utils/vehicle-state';
export { tashkentHm } from './utils/vehicle-pick';
export { vehicleFromMine } from './utils/my-vehicle-on-map';
export { formatPlate, vehicleTitle, type PlateParts } from './utils/plate-number';
export { splitPlaceName } from './utils/place-name';
export { etaText } from './utils/eta';
export {
  DEFAULT_FAST_KMH,
  ROUTE_BAND_COLOR,
  ROUTE_CASING_COLOR,
  SLOW_KMH,
  nearestRoutePoint,
  routeArrows,
  routeSegments,
  speedBand,
  type SpeedBand,
} from './utils/route-style';
export {
  blockAllowsRequest,
  minutesLeft,
  needsRequest,
  orderPickOptions,
  pickBlockText,
  pickKind,
  pickKindText,
  requestReasonText,
  shiftTrace,
  type PickKind,
  type ShiftTraceLine,
} from './utils/vehicle-handover';
export { shiftMonth, vehicleReportVerdict } from './utils/vehicle-report';
export {
  agoText,
  kmText,
  matchesVehicleFilter,
  sinceText,
  vehicleDurationText,
  vehicleStatus,
} from './utils/vehicle-status';
export { boardVisitLabel, visitDistanceText } from './utils/order-visit';
export {
  driverStopPlan,
  isCarriedToWorkshop,
  type DriverStopPlan,
} from './utils/stop-plan';
export type { BoardVisit } from './utils/order-visit';
export type { VehicleFilter } from './utils/vehicle-status';
export type { VehicleReportIssue, VehicleReportTone } from './utils/vehicle-report';
export {
  MAP_LEGEND_MARKS,
  MAP_LEGEND_ROUTE,
  MAP_LEGEND_VEHICLE,
  mapLegendSections,
  resolveMapLegendKind,
  type MapLegendKey,
  type MapLegendKind,
  type MapLegendSections,
} from './utils/vehicle-map-legend';
export {
  PLAYBACK_SPEEDS,
  PLAYBACK_TICK_MS,
  liveRoute,
  nearestPointIndex,
  playbackFrame,
  type PlaybackFrame,
  type PlaybackSpeed,
} from './utils/route-playback';
export {
  VEHICLE_LOW_BATTERY,
  deviceNeedsAttention,
  vehicleAttention,
  type VehicleAttention,
} from './utils/vehicle-attention';
export {
  ENGINE_DEVICE_MAX_KMH,
  engineGprsCheck,
  engineSmsCommand,
  engineStateTone,
  isEngineBlocked,
  type EngineGprsCheck,
} from './utils/vehicle-engine';
export {
  ALERT_EVENTS,
  TIMELINE_PREVIEW,
  VEHICLE_HISTORY_DAYS,
  ZONE_EVENTS,
  buildTimeline,
  collapseTimeline,
  overspeedText,
  hiddenNotableCount,
  dayWorkSpan,
  isIdleDay,
  shiftDay,
  splitMinutes,
  vehiclePosition,
  type TimelineItem,
} from './utils/vehicle-timeline';
