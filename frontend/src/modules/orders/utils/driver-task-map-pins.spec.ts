import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import {
  driverMapStageTabKey,
  driverTaskMapPins,
} from './driver-task-map-pins';

describe('driverTaskMapPins', () => {
  it('koordinatasi borlarini pin qiladi, yo‘qlarini sanaydi', () => {
    const { pins, missingCoords } = driverTaskMapPins(
      [
        {
          id: 'a',
          orderNumber: 1,
          customer: {
            fullName: 'Ali',
            address: 'Chilonzor',
            locationLat: '41.3',
            locationLng: '69.2',
          },
        },
        {
          id: 'b',
          orderNumber: 2,
          customer: { fullName: 'Vali', address: 'Yunusobod' },
        },
      ],
      'pickup',
    );
    expect(pins).toHaveLength(1);
    expect(pins[0].id).toBe('a');
    expect(pins[0].label).toBe('1');
    expect(pins[0].color).toBe('#0ea5e9');
    expect(missingCoords).toBe(1);
  });

  it('yetkazishda yashil rang', () => {
    const { pins } = driverTaskMapPins(
      [
        {
          id: 'a',
          orderNumber: 5,
          customer: { locationLat: 41.3, locationLng: 69.2 },
        },
      ],
      'delivery',
    );
    expect(pins[0].color).toBe('#14d34b');
    expect(pins[0].label).toBe('1');
  });

  it('mobil va web vazifalar ekranida xarita ko‘rinishi bor', () => {
    const mobile = readFileSync(
      join(__dirname, '../../../../../mobile/app/(tabs)/tasks.tsx'),
      'utf8',
    );
    // Ro‘yxat|Xarita — sahifa tepasida (`TasksPage`), bosqich ichida emas.
    const web = readFileSync(
      join(__dirname, '../../../pages/TasksPage.tsx'),
      'utf8',
    );
    const map = readFileSync(
      join(__dirname, '../../../pages/tasks/DriverTasksMap.tsx'),
      'utf8',
    );
    expect(mobile).toContain('DriverTasksMap');
    expect(mobile).toContain("value: 'map'");
    expect(web).toContain('DriverTasksMap');
    expect(web).toContain('value="map"');
    // Mijoz pinlari my-tasks dan; mashina joyi /vehicles/mine dan.
    expect(map).toContain('useDriverMapStops');
    expect(map).toContain('useMyVehicle');
    // Pin rangi/matni — olish/berish (admin «haydovchida» emas).
    expect(map).toContain("orderLegend: 'driver'");
    expect(map).toContain('kind: o.phase');
    expect(map).toContain('mapPinPickup');
    expect(map).toContain('mapPinDelivery');
    // To‘g‘ri chiziq yo‘q; tafsilot — o‘ng panel (suzuvchi/overlay emas).
    expect(map).toContain('links: []');
    expect(map).toContain('mapStopsTitle');
    expect(map).toContain('StopRow');
    expect(map).not.toContain('overlay=');
  });

  it('legenda rejimlari chalkashmasin', () => {
    const legend = readFileSync(
      join(__dirname, '../../../components/vehicles/VehicleMapLegend.tsx'),
      'utf8',
    );
    const fleet = readFileSync(
      join(__dirname, '../../../components/vehicles/FleetMap.tsx'),
      'utf8',
    );
    expect(legend).toContain('mapLegendSections(kind)');
    expect(fleet).toContain('resolveMapLegendKind');
  });

  it('bosqich tab kaliti camelCase', () => {
    expect(driverMapStageTabKey('pickup', 'en_route')).toBe(
      'tasks.driver.tabs.pickupEnRoute',
    );
    expect(driverMapStageTabKey('delivery', 'in_van')).toBe(
      'tasks.driver.tabs.deliveryInVan',
    );
  });
});

