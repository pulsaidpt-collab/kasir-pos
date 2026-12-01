import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  gamingConsoles,
  gamingSessions,
  hotelBookings,
  hotelRooms,
  kitchenOrders,
  laundryOrders,
  rentalContracts,
  rentalItems,
  restaurantTables,
  serviceBookings,
  workshopOrders,
} from '../../db/schema.ts';

// --- RESTAURANT & CAFE ---
export async function getRestaurantState(businessId: string) {
  const [tables, orders] = await Promise.all([
    db.select().from(restaurantTables).where(eq(restaurantTables.businessId, businessId)),
    db.select().from(kitchenOrders).where(eq(kitchenOrders.businessId, businessId)).orderBy(desc(kitchenOrders.createdAt)).limit(60),
  ]);
  return { tables, orders };
}

export async function createKitchenOrder(input: {
  businessId: string;
  branchId: string;
  tableId?: string | null;
  orderType: string;
  customerName?: string;
  items: Array<{ name: string; qty: number; price: number; modifiers?: string; notes?: string }>;
  notes?: string;
}) {
  return await db.transaction(async (tx) => {
    const orderNumber = `KDS-${Date.now().toString().slice(-5)}`;
    const totalAmount = input.items.reduce((s, it) => s + it.qty * it.price, 0);
    const [order] = await tx
      .insert(kitchenOrders)
      .values({
        businessId: input.businessId,
        branchId: input.branchId,
        tableId: input.tableId || null,
        orderNumber,
        orderType: input.orderType,
        customerName: input.customerName || 'Tamu',
        items: input.items,
        status: 'baru',
        totalAmount,
        notes: input.notes || null,
      })
      .returning();

    if (input.tableId) {
      await tx
        .update(restaurantTables)
        .set({ status: 'occupied', currentOrderId: order.id })
        .where(and(eq(restaurantTables.id, input.tableId), eq(restaurantTables.businessId, input.businessId)));
    }
    return order;
  });
}

// --- PLAYSTATION / GAME CENTER (Server-Side Timer & Billing) ---
export async function getGamingState(businessId: string) {
  const [consoles, sessions] = await Promise.all([
    db.select().from(gamingConsoles).where(eq(gamingConsoles.businessId, businessId)),
    db.select().from(gamingSessions).where(eq(gamingSessions.businessId, businessId)).orderBy(desc(gamingSessions.startedAt)).limit(40),
  ]);
  return { consoles, sessions, serverTimeMs: Date.now() };
}

export function calculateGamingBillServer(session: typeof gamingSessions.$inferSelect, now = new Date()): { elapsedSeconds: number; timeBill: number; totalBill: number } {
  const endRef = session.endedAt || session.pausedAt || now;
  const totalMs = Math.max(0, endRef.getTime() - session.startedAt.getTime());
  const elapsedSeconds = Math.max(0, Math.floor(totalMs / 1000) - session.accumulatedPausedSeconds);
  const billableMinutes = Math.max(15, Math.ceil(elapsedSeconds / 60));
  const timeBill = Math.round((billableMinutes / 60) * session.hourlyRate);
  return {
    elapsedSeconds,
    timeBill,
    totalBill: timeBill + session.snackTotal,
  };
}

export async function startGamingSession(input: {
  businessId: string;
  consoleId: string;
  customerName?: string;
  packageMinutes?: number | null;
}) {
  return await db.transaction(async (tx) => {
    const [cons] = await tx
      .select()
      .from(gamingConsoles)
      .where(and(eq(gamingConsoles.id, input.consoleId), eq(gamingConsoles.businessId, input.businessId)));
    if (!cons) throw new Error('Konsol tidak ditemukan.');
    if (cons.status !== 'tersedia') throw new Error('Konsol sedang digunakan.');

    const [sess] = await tx
      .insert(gamingSessions)
      .values({
        businessId: input.businessId,
        consoleId: cons.id,
        customerName: input.customerName || 'Pemain',
        startedAt: new Date(),
        packageMinutes: input.packageMinutes || null,
        hourlyRate: cons.hourlyRate,
        status: 'active',
      })
      .returning();

    await tx
      .update(gamingConsoles)
      .set({ status: 'aktif', activeSessionId: sess.id })
      .where(eq(gamingConsoles.id, cons.id));

    return sess;
  });
}

export async function controlGamingSession(input: {
  businessId: string;
  sessionId: string;
  action: 'pause' | 'resume' | 'stop' | 'add_snack';
  snackAmount?: number;
}) {
  return await db.transaction(async (tx) => {
    const [sess] = await tx
      .select()
      .from(gamingSessions)
      .where(and(eq(gamingSessions.id, input.sessionId), eq(gamingSessions.businessId, input.businessId)));
    if (!sess) throw new Error('Sesi konsol tidak ditemukan.');

    const now = new Date();
    if (input.action === 'add_snack') {
      const add = Math.max(0, Math.round(input.snackAmount || 0));
      const [updated] = await tx
        .update(gamingSessions)
        .set({ snackTotal: sess.snackTotal + add })
        .where(eq(gamingSessions.id, sess.id))
        .returning();
      return updated;
    }

    if (input.action === 'pause' && sess.status === 'active') {
      const [updated] = await tx
        .update(gamingSessions)
        .set({ status: 'paused', pausedAt: now })
        .where(eq(gamingSessions.id, sess.id))
        .returning();
      await tx.update(gamingConsoles).set({ status: 'jeda' }).where(eq(gamingConsoles.id, sess.consoleId));
      return updated;
    }

    if (input.action === 'resume' && sess.status === 'paused' && sess.pausedAt) {
      const pausedSec = Math.floor((now.getTime() - sess.pausedAt.getTime()) / 1000);
      const [updated] = await tx
        .update(gamingSessions)
        .set({
          status: 'active',
          pausedAt: null,
          accumulatedPausedSeconds: sess.accumulatedPausedSeconds + Math.max(0, pausedSec),
        })
        .where(eq(gamingSessions.id, sess.id))
        .returning();
      await tx.update(gamingConsoles).set({ status: 'aktif' }).where(eq(gamingConsoles.id, sess.consoleId));
      return updated;
    }

    if (input.action === 'stop' && sess.status !== 'completed') {
      let extraPause = 0;
      if (sess.status === 'paused' && sess.pausedAt) {
        extraPause = Math.max(0, Math.floor((now.getTime() - sess.pausedAt.getTime()) / 1000));
      }
      const finalized = {
        ...sess,
        endedAt: now,
        pausedAt: null,
        accumulatedPausedSeconds: sess.accumulatedPausedSeconds + extraPause,
      };
      const billing = calculateGamingBillServer(finalized, now);
      const [updated] = await tx
        .update(gamingSessions)
        .set({
          status: 'completed',
          endedAt: now,
          pausedAt: null,
          accumulatedPausedSeconds: finalized.accumulatedPausedSeconds,
          totalBill: billing.totalBill,
        })
        .where(eq(gamingSessions.id, sess.id))
        .returning();

      await tx
        .update(gamingConsoles)
        .set({ status: 'tersedia', activeSessionId: null })
        .where(eq(gamingConsoles.id, sess.consoleId));

      return updated;
    }

    return sess;
  });
}

// --- LAUNDRY, BOOKING, WORKSHOP, RENTAL, HOTEL ---
export async function listVerticalModuleData(businessId: string, moduleKey: string) {
  switch (moduleKey) {
    case 'restaurant':
      return getRestaurantState(businessId);
    case 'gaming':
      return getGamingState(businessId);
    case 'booking':
      return {
        bookings: await db.select().from(serviceBookings).where(eq(serviceBookings.businessId, businessId)).orderBy(desc(serviceBookings.createdAt)).limit(60),
      };
    case 'laundry':
      return {
        orders: await db.select().from(laundryOrders).where(eq(laundryOrders.businessId, businessId)).orderBy(desc(laundryOrders.createdAt)).limit(60),
      };
    case 'workshop':
      return {
        orders: await db.select().from(workshopOrders).where(eq(workshopOrders.businessId, businessId)).orderBy(desc(workshopOrders.createdAt)).limit(60),
      };
    case 'rental':
      return {
        items: await db.select().from(rentalItems).where(eq(rentalItems.businessId, businessId)),
        contracts: await db.select().from(rentalContracts).where(eq(rentalContracts.businessId, businessId)).orderBy(desc(rentalContracts.createdAt)).limit(60),
      };
    case 'hotel':
      return {
        rooms: await db.select().from(hotelRooms).where(eq(hotelRooms.businessId, businessId)),
        bookings: await db.select().from(hotelBookings).where(eq(hotelBookings.businessId, businessId)).orderBy(desc(hotelBookings.createdAt)).limit(60),
      };
    default:
      return {};
  }
}
