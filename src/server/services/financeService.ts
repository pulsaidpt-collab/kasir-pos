import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  auditLogs,
  cashMovements,
  cashSessions,
  customers,
  expenses,
  payablePayments,
  payables,
  receivablePayments,
  receivables,
  suppliers,
} from '../../db/schema.ts';

export async function openCashSession(input: {
  businessId: string;
  branchId: string;
  cashierId: string;
  cashierName: string;
  openingBalance: number;
  notes?: string;
}) {
  try {
    const [existingOpen] = await db
      .select()
      .from(cashSessions)
      .where(
        and(
          eq(cashSessions.businessId, input.businessId),
          eq(cashSessions.branchId, input.branchId),
          eq(cashSessions.status, 'open')
        )
      );
    if (existingOpen) {
      throw new Error('Masih ada shift kasir yang aktif di cabang ini.');
    }

    const bal = Math.max(0, Math.round(input.openingBalance));
    const [session] = await db
      .insert(cashSessions)
      .values({
        businessId: input.businessId,
        branchId: input.branchId,
        cashierId: input.cashierId,
        openingBalance: bal,
        expectedClosingBalance: bal,
        status: 'open',
        notes: input.notes || null,
      })
      .returning();

    await db.insert(auditLogs).values({
      businessId: input.businessId,
      branchId: input.branchId,
      actorId: input.cashierId,
      actorName: input.cashierName,
      action: 'shift_open',
      entity: 'cash_session',
      entityId: session.id,
      metadata: { openingBalance: bal },
    });

    return session;
  } catch (err: any) {
    console.error('openCashSession failed:', err);
    throw new Error(err?.message || 'Gagal membuka shift kasir.', { cause: err });
  }
}

export async function recordCashMovement(input: {
  businessId: string;
  sessionId: string;
  type: 'cash_in' | 'cash_out';
  amount: number;
  description: string;
  actorId: string;
  actorName: string;
}) {
  try {
    return await db.transaction(async (tx) => {
      const [sess] = await tx
        .select()
        .from(cashSessions)
        .where(and(eq(cashSessions.id, input.sessionId), eq(cashSessions.businessId, input.businessId)));
      if (!sess || sess.status !== 'open') {
        throw new Error('Shift kasir tidak ditemukan atau sudah ditutup.');
      }

      const amt = Math.max(1, Math.round(input.amount));
      const delta = input.type === 'cash_in' ? amt : -amt;

      const [updated] = await tx
        .update(cashSessions)
        .set({ expectedClosingBalance: sess.expectedClosingBalance + delta })
        .where(eq(cashSessions.id, sess.id))
        .returning();

      const [movement] = await tx
        .insert(cashMovements)
        .values({
          businessId: input.businessId,
          sessionId: sess.id,
          type: input.type,
          amount: delta,
          description: input.description,
          actorId: input.actorId,
        })
        .returning();

      await tx.insert(auditLogs).values({
        businessId: input.businessId,
        branchId: sess.branchId,
        actorId: input.actorId,
        actorName: input.actorName,
        action: input.type,
        entity: 'cash_session',
        entityId: sess.id,
        metadata: { amount: delta, description: input.description },
      });

      return { session: updated, movement };
    });
  } catch (err: any) {
    console.error('recordCashMovement failed:', err);
    throw new Error(err?.message || 'Gagal mencatat mutasi kas.', { cause: err });
  }
}

export async function closeCashSession(input: {
  businessId: string;
  sessionId: string;
  actualClosingBalance: number;
  notes?: string;
  actorId: string;
  actorName: string;
}) {
  try {
    const [sess] = await db
      .select()
      .from(cashSessions)
      .where(and(eq(cashSessions.id, input.sessionId), eq(cashSessions.businessId, input.businessId)));
    if (!sess || sess.status !== 'open') {
      throw new Error('Shift kasir tidak ditemukan atau sudah ditutup.');
    }

    const actual = Math.max(0, Math.round(input.actualClosingBalance));
    const discrepancy = actual - sess.expectedClosingBalance;

    const [closed] = await db
      .update(cashSessions)
      .set({
        actualClosingBalance: actual,
        discrepancy,
        status: 'closed',
        notes: input.notes || sess.notes,
        closedAt: new Date(),
      })
      .where(eq(cashSessions.id, sess.id))
      .returning();

    await db.insert(auditLogs).values({
      businessId: input.businessId,
      branchId: sess.branchId,
      actorId: input.actorId,
      actorName: input.actorName,
      action: 'shift_close',
      entity: 'cash_session',
      entityId: sess.id,
      metadata: { expected: sess.expectedClosingBalance, actual, discrepancy },
    });

    return closed;
  } catch (err: any) {
    console.error('closeCashSession failed:', err);
    throw new Error(err?.message || 'Gagal menutup shift kasir.', { cause: err });
  }
}

export async function payReceivable(input: {
  businessId: string;
  receivableId: string;
  amount: number;
  paymentMethod: string;
  notes?: string;
  actorId: string;
  actorName: string;
}) {
  try {
    return await db.transaction(async (tx) => {
      const [rec] = await tx
        .select()
        .from(receivables)
        .where(and(eq(receivables.id, input.receivableId), eq(receivables.businessId, input.businessId)));
      if (!rec) throw new Error('Data piutang tidak ditemukan.');

      const remaining = rec.totalAmount - rec.paidAmount;
      const payAmt = Math.min(remaining, Math.max(1, Math.round(input.amount)));
      const newPaid = rec.paidAmount + payAmt;
      const status = newPaid >= rec.totalAmount ? 'paid' : 'partial';

      const [updatedRec] = await tx
        .update(receivables)
        .set({ paidAmount: newPaid, status, updatedAt: new Date() })
        .where(eq(receivables.id, rec.id))
        .returning();

      await tx.insert(receivablePayments).values({
        receivableId: rec.id,
        amount: payAmt,
        paymentMethod: input.paymentMethod,
        notes: input.notes || null,
        actorId: input.actorId,
      });

      const [cust] = await tx.select().from(customers).where(eq(customers.id, rec.customerId));
      if (cust) {
        await tx
          .update(customers)
          .set({ receivableBalance: Math.max(0, cust.receivableBalance - payAmt), updatedAt: new Date() })
          .where(eq(customers.id, cust.id));
      }

      await tx.insert(auditLogs).values({
        businessId: input.businessId,
        actorId: input.actorId,
        actorName: input.actorName,
        action: 'receivable_payment',
        entity: 'receivable',
        entityId: rec.id,
        metadata: { amount: payAmt, paymentMethod: input.paymentMethod },
      });

      return updatedRec;
    });
  } catch (err: any) {
    console.error('payReceivable failed:', err);
    throw new Error(err?.message || 'Gagal mencatat pembayaran piutang.', { cause: err });
  }
}

export async function payPayable(input: {
  businessId: string;
  payableId: string;
  amount: number;
  paymentMethod: string;
  notes?: string;
  actorId: string;
  actorName: string;
}) {
  try {
    return await db.transaction(async (tx) => {
      const [pay] = await tx
        .select()
        .from(payables)
        .where(and(eq(payables.id, input.payableId), eq(payables.businessId, input.businessId)));
      if (!pay) throw new Error('Data hutang tidak ditemukan.');

      const remaining = pay.totalAmount - pay.paidAmount;
      const payAmt = Math.min(remaining, Math.max(1, Math.round(input.amount)));
      const newPaid = pay.paidAmount + payAmt;
      const status = newPaid >= pay.totalAmount ? 'paid' : 'partial';

      const [updatedPay] = await tx
        .update(payables)
        .set({ paidAmount: newPaid, status, updatedAt: new Date() })
        .where(eq(payables.id, pay.id))
        .returning();

      await tx.insert(payablePayments).values({
        payableId: pay.id,
        amount: payAmt,
        paymentMethod: input.paymentMethod,
        notes: input.notes || null,
        actorId: input.actorId,
      });

      const [sup] = await tx.select().from(suppliers).where(eq(suppliers.id, pay.supplierId));
      if (sup) {
        await tx
          .update(suppliers)
          .set({ payableBalance: Math.max(0, sup.payableBalance - payAmt), updatedAt: new Date() })
          .where(eq(suppliers.id, sup.id));
      }

      await tx.insert(auditLogs).values({
        businessId: input.businessId,
        actorId: input.actorId,
        actorName: input.actorName,
        action: 'payable_payment',
        entity: 'payable',
        entityId: pay.id,
        metadata: { amount: payAmt, paymentMethod: input.paymentMethod },
      });

      return updatedPay;
    });
  } catch (err: any) {
    console.error('payPayable failed:', err);
    throw new Error(err?.message || 'Gagal mencatat pembayaran hutang.', { cause: err });
  }
}

export async function listFinanceOverview(businessId: string) {
  try {
    const [sessions, movements, expenseRows, recRows, payRows, custRows, supRows] = await Promise.all([
      db.select().from(cashSessions).where(eq(cashSessions.businessId, businessId)).orderBy(desc(cashSessions.openedAt)).limit(30),
      db.select().from(cashMovements).where(eq(cashMovements.businessId, businessId)).orderBy(desc(cashMovements.createdAt)).limit(60),
      db.select().from(expenses).where(eq(expenses.businessId, businessId)).orderBy(desc(expenses.createdAt)).limit(100),
      db.select().from(receivables).where(eq(receivables.businessId, businessId)).orderBy(desc(receivables.createdAt)),
      db.select().from(payables).where(eq(payables.businessId, businessId)).orderBy(desc(payables.createdAt)),
      db.select().from(customers).where(eq(customers.businessId, businessId)),
      db.select().from(suppliers).where(eq(suppliers.businessId, businessId)),
    ]);

    return {
      cashSessions: sessions,
      cashMovements: movements,
      expenses: expenseRows,
      receivables: recRows.map((r) => ({
        ...r,
        customerName: custRows.find((c) => c.id === r.customerId)?.name || 'Pelanggan',
      })),
      payables: payRows.map((p) => ({
        ...p,
        supplierName: supRows.find((s) => s.id === p.supplierId)?.name || 'Pemasok',
      })),
    };
  } catch (err) {
    console.error('listFinanceOverview failed:', err);
    throw new Error('Gagal memuat ringkasan keuangan.', { cause: err });
  }
}
