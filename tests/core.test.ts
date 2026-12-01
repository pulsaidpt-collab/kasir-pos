import test from 'node:test';
import assert from 'node:assert/strict';
import { formatDateId, formatNumberId, formatRupiah } from '../src/shared/format.ts';
import {
  ALL_PERMISSIONS,
  BUSINESS_TYPES,
  DEFAULT_ROLE_TEMPLATES,
  MODULES_CATALOG,
  getBusinessTypeMeta,
} from '../src/shared/businessConfig.ts';
import {
  assertBranchAccess,
  assertWarehouseAccess,
  hasModuleAccess,
  hasPermission,
  type TenantContext,
} from '../src/server/middleware/tenant.ts';
import { calculateGamingBillServer } from '../src/server/services/moduleService.ts';

test('Format regional Indonesia (IDR dan tanggal DD/MM/YYYY)', () => {
  assert.equal(formatRupiah(1250000), 'Rp1.250.000');
  assert.equal(formatRupiah(0), 'Rp0');
  assert.equal(formatRupiah(null), 'Rp0');
  assert.equal(formatNumberId(25000), '25.000');

  const formattedDate = formatDateId('2026-12-01T10:30:00.000Z');
  assert.match(formattedDate, /^\d{2}\/\d{2}\/2026$/);
});

test('Konfigurasi 29 jenis usaha dan modul katalog lengkap', () => {
  assert.equal(BUSINESS_TYPES.length, 29);
  assert.ok(MODULES_CATALOG.length >= 19);

  const cafe = getBusinessTypeMeta('cafe');
  assert.equal(cafe.id, 'cafe');
  assert.ok(cafe.defaultModules.includes('restaurant'));

  const ps = getBusinessTypeMeta('game_center');
  assert.ok(ps.defaultModules.includes('gaming'));

  assert.equal(DEFAULT_ROLE_TEMPLATES.owner.isProtectedOwner, true);
  assert.deepEqual(DEFAULT_ROLE_TEMPLATES.owner.permissions, ALL_PERMISSIONS);
});

test('Isolasi tenant, RBAC permission, modul, dan akses cabang/gudang', () => {
  const baseCtx: TenantContext = {
    businessId: '11111111-1111-1111-1111-111111111111',
    business: {} as any,
    member: {} as any,
    role: {} as any,
    isOwner: false,
    permissions: new Set(['pos.view', 'pos.create']),
    enabledModules: new Set(['pos', 'products', 'gaming']),
    allowedBranchIds: ['branch-a'],
    allowedWarehouseIds: ['wh-a'],
    branchAccessMode: 'specific',
    allowedModulesForUser: ['pos'],
  };

  assert.equal(hasPermission(baseCtx, 'pos.create'), true);
  assert.equal(hasPermission(baseCtx, 'pos.void'), false);
  assert.equal(hasModuleAccess(baseCtx, 'pos'), true);
  assert.equal(hasModuleAccess(baseCtx, 'gaming'), false); // diaktifkan di bisnis tapi tidak diizinkan utk user
  assert.equal(hasModuleAccess(baseCtx, 'hotel'), false); // nonaktif di bisnis

  assert.equal(assertBranchAccess(baseCtx, 'branch-a'), true);
  assert.equal(assertBranchAccess(baseCtx, 'branch-b'), false);
  assert.equal(assertWarehouseAccess(baseCtx, 'wh-a'), true);
  assert.equal(assertWarehouseAccess(baseCtx, 'wh-b'), false);

  const ownerCtx: TenantContext = { ...baseCtx, isOwner: true };
  assert.equal(hasPermission(ownerCtx, 'pos.void'), true);
  assert.equal(hasModuleAccess(ownerCtx, 'gaming'), true);
  assert.equal(assertBranchAccess(ownerCtx, 'branch-b'), true);
});

test('Perhitungan billing server-side PlayStation / Game Center (termasuk jeda & snack)', () => {
  const start = new Date('2026-12-01T10:00:00.000Z');
  const now = new Date('2026-12-01T11:30:00.000Z'); // 90 menit total

  const result = calculateGamingBillServer(
    {
      id: 'sess-1',
      businessId: 'biz-1',
      consoleId: 'cons-1',
      customerName: 'Budi',
      startedAt: start,
      pausedAt: null,
      endedAt: null,
      accumulatedPausedSeconds: 1800, // jeda 30 menit -> bersih 60 menit
      packageMinutes: null,
      hourlyRate: 20000,
      snackTotal: 15000,
      totalBill: 0,
      status: 'active',
    },
    now
  );

  assert.equal(result.elapsedSeconds, 3600);
  assert.equal(result.timeBill, 20000);
  assert.equal(result.totalBill, 35000);

  // Minimal billing 15 menit jika baru sebentar
  const shortResult = calculateGamingBillServer(
    {
      id: 'sess-2',
      businessId: 'biz-1',
      consoleId: 'cons-1',
      customerName: 'Andi',
      startedAt: start,
      pausedAt: null,
      endedAt: null,
      accumulatedPausedSeconds: 0,
      packageMinutes: null,
      hourlyRate: 20000,
      snackTotal: 0,
      totalBill: 0,
      status: 'active',
    },
    new Date('2026-12-01T10:05:00.000Z')
  );

  assert.equal(shortResult.elapsedSeconds, 300);
  assert.equal(shortResult.timeBill, 5000); // 15/60 * 20.000 = 5.000
});
