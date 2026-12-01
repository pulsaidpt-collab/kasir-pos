import { and, desc, eq, gte, inArray, isNull, lte } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  auditLogs,
  customers,
  expenses,
  inventories,
  payables,
  products,
  receivables,
  saleItems,
  salePayments,
  sales,
} from '../../db/schema.ts';

export async function getDashboardAndReports(params: {
  businessId: string;
  branchId?: string;
  startDate?: string;
  endDate?: string;
  includeProfit: boolean;
}) {
  try {
    const start = params.startDate
      ? new Date(`${params.startDate}T00:00:00+07:00`)
      : new Date(Date.now() - 30 * 86400_000);
    const end = params.endDate
      ? new Date(`${params.endDate}T23:59:59+07:00`)
      : new Date();

    const saleConditions = [
      eq(sales.businessId, params.businessId),
      gte(sales.createdAt, start),
      lte(sales.createdAt, end),
    ];
    if (params.branchId) {
      saleConditions.push(eq(sales.branchId, params.branchId));
    }

    const saleRows = await db
      .select()
      .from(sales)
      .where(and(...saleConditions))
      .orderBy(desc(sales.createdAt));

    const validSales = saleRows.filter((s) => s.status !== 'voided' && s.status !== 'refunded');
    const saleIds = validSales.map((s) => s.id);

    const [itemsRows, paymentsRows, prodRows, invRows, expenseRows, recRows, payRows, custRows, recentLogs] =
      await Promise.all([
        saleIds.length > 0 ? db.select().from(saleItems).where(inArray(saleItems.saleId, saleIds)) : Promise.resolve([]),
        saleIds.length > 0 ? db.select().from(salePayments).where(inArray(salePayments.saleId, saleIds)) : Promise.resolve([]),
        db.select().from(products).where(and(eq(products.businessId, params.businessId), isNull(products.deletedAt))),
        db.select().from(inventories).where(eq(inventories.businessId, params.businessId)),
        db.select().from(expenses).where(eq(expenses.businessId, params.businessId)),
        db.select().from(receivables).where(eq(receivables.businessId, params.businessId)),
        db.select().from(payables).where(eq(payables.businessId, params.businessId)),
        db.select().from(customers).where(eq(customers.businessId, params.businessId)),
        db.select().from(auditLogs).where(eq(auditLogs.businessId, params.businessId)).orderBy(desc(auditLogs.createdAt)).limit(15),
      ]);

    const todayKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
    const todaySales = validSales.filter(
      (s) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date(s.createdAt)) === todayKey
    );

    const totalRevenue = validSales.reduce((acc, s) => acc + s.grandTotal, 0);
    const todayRevenue = todaySales.reduce((acc, s) => acc + s.grandTotal, 0);
    const totalDiscount = validSales.reduce((acc, s) => acc + s.discountTotal, 0);
    const totalTax = validSales.reduce((acc, s) => acc + s.taxTotal, 0);
    const totalCost = validSales.reduce((acc, s) => acc + s.costTotal, 0);

    const hasCostData = validSales.some((s) => s.costTotal > 0);
    const grossProfit = params.includeProfit && hasCostData ? totalRevenue - totalTax - totalCost : null;
    const totalExpenses = expenseRows
      .filter((e) => {
        const d = new Date(`${e.expenseDate}T12:00:00+07:00`);
        return d >= start && d <= end;
      })
      .reduce((acc, e) => acc + e.amount, 0);
    const netProfit = grossProfit !== null ? grossProfit - totalExpenses : null;

    let cashSalesTotal = 0;
    let nonCashSalesTotal = 0;
    const paymentBreakdownMap = new Map<string, number>();

    for (const p of paymentsRows) {
      const prev = paymentBreakdownMap.get(p.paymentMethodName) || 0;
      paymentBreakdownMap.set(p.paymentMethodName, prev + p.amount);
      if (p.paymentType === 'cash') cashSalesTotal += p.amount;
      else nonCashSalesTotal += p.amount;
    }

    // Top products
    const productStatsMap = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const it of itemsRows) {
      const key = it.productId || it.productName;
      const cur = productStatsMap.get(key) || { name: it.productName, qty: 0, revenue: 0 };
      cur.qty += it.quantity;
      cur.revenue += it.lineTotal;
      productStatsMap.set(key, cur);
    }
    const topProducts = Array.from(productStatsMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);

    // Daily trend
    const trendMap = new Map<string, { date: string; revenue: number; profit: number; count: number }>();
    for (const s of validSales) {
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date(s.createdAt));
      const cur = trendMap.get(day) || { date: day, revenue: 0, profit: 0, count: 0 };
      cur.revenue += s.grandTotal;
      cur.profit += s.grandTotal - s.taxTotal - s.costTotal;
      cur.count += 1;
      trendMap.set(day, cur);
    }
    const dailyTrend = Array.from(trendMap.values()).sort((a, b) => a.date.localeCompare(b.date));

    // Stock metrics
    let lowStockCount = 0;
    let outOfStockCount = 0;
    let inventoryValuation = 0;
    const lowStockItems: Array<{ id: string; name: string; stock: number; minStock: number; unit: string }> = [];

    for (const p of prodRows) {
      if (!p.trackStock) continue;
      const stock = invRows
        .filter((i) => i.productId === p.id)
        .reduce((sum, i) => sum + i.quantity, 0);
      inventoryValuation += stock * p.purchasePrice;
      if (stock <= 0) {
        outOfStockCount += 1;
        lowStockItems.push({ id: p.id, name: p.name, stock, minStock: p.minStock, unit: p.unit });
      } else if (stock <= p.minStock) {
        lowStockCount += 1;
        lowStockItems.push({ id: p.id, name: p.name, stock, minStock: p.minStock, unit: p.unit });
      }
    }

    const totalReceivables = recRows
      .filter((r) => r.status !== 'paid')
      .reduce((s, r) => s + (r.totalAmount - r.paidAmount), 0);
    const totalPayables = payRows
      .filter((p) => p.status !== 'paid')
      .reduce((s, p) => s + (p.totalAmount - p.paidAmount), 0);

    // Best customers
    const custSpendMap = new Map<string, number>();
    for (const s of validSales) {
      if (!s.customerId) continue;
      custSpendMap.set(s.customerId, (custSpendMap.get(s.customerId) || 0) + s.grandTotal);
    }
    const topCustomers = Array.from(custSpendMap.entries())
      .map(([cid, total]) => ({
        id: cid,
        name: custRows.find((c) => c.id === cid)?.name || 'Pelanggan',
        totalSpend: total,
      }))
      .sort((a, b) => b.totalSpend - a.totalSpend)
      .slice(0, 5);

    return {
      summary: {
        todayRevenue,
        todayCount: todaySales.length,
        totalRevenue,
        totalTransactions: validSales.length,
        grossProfit,
        netProfit,
        totalExpenses,
        totalDiscount,
        totalTax,
        cashSalesTotal,
        nonCashSalesTotal,
        totalReceivables,
        totalPayables,
        inventoryValuation,
        lowStockCount,
        outOfStockCount,
      },
      paymentBreakdown: Array.from(paymentBreakdownMap.entries()).map(([method, amount]) => ({ method, amount })),
      topProducts,
      topCustomers,
      dailyTrend,
      lowStockItems: lowStockItems.slice(0, 8),
      recentSales: saleRows.slice(0, 8),
      recentActivities: recentLogs,
    };
  } catch (err) {
    console.error('getDashboardAndReports failed:', err);
    throw new Error('Gagal menyusun laporan usaha.', { cause: err });
  }
}
