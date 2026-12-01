import React from 'react';
import { formatDateTimeId, formatRupiah } from '../shared/format.ts';
import type { BusinessSummary } from '../context/AuthContext.tsx';
import { Icon } from './Icon.tsx';

export interface ReceiptData {
  transactionNumber: string;
  createdAt: string;
  cashierName?: string;
  customerName?: string;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  grandTotal: number;
  paidTotal: number;
  changeTotal: number;
  notes?: string | null;
  status: string;
  items: Array<{
    productName: string;
    quantity: number;
    unit: string;
    unitPrice: number;
    discountAmount?: number;
    lineTotal: number;
  }>;
  payments: Array<{
    paymentMethodName: string;
    amount: number;
  }>;
}

interface ReceiptPreviewModalProps {
  business: BusinessSummary;
  receipt: ReceiptData;
  onClose: () => void;
}

export const ReceiptPreviewModal: React.FC<ReceiptPreviewModalProps> = ({
  business,
  receipt,
  onClose,
}) => {
  const widthClass =
    business.receiptWidth === '58mm'
      ? 'max-w-[260px]'
      : business.receiptWidth === 'A4'
      ? 'max-w-lg'
      : 'max-w-[330px]';

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
              Pratinjau Struk ({business.receiptWidth})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {receipt.transactionNumber}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-md cursor-pointer"
            >
              <Icon name="print" className="text-[16px]" />
              <span>Cetak Struk</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
              aria-label="Tutup"
            >
              <Icon name="close" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto bg-slate-100 dark:bg-slate-950 flex justify-center">
          <div
            id="printable-receipt"
            className={`w-full ${widthClass} bg-white text-slate-900 p-5 border border-slate-200 font-mono-num text-xs leading-relaxed`}
          >
            <div className="text-center pb-3 border-b border-dashed border-slate-300">
              <div className="font-bold text-sm uppercase">{business.receiptHeader || business.name}</div>
              {business.address && <div className="text-[11px] text-slate-600 mt-0.5">{business.address}</div>}
              {business.phone && <div className="text-[11px] text-slate-600">Telp: {business.phone}</div>}
            </div>

            <div className="py-2.5 border-b border-dashed border-slate-300 space-y-0.5 text-[11px]">
              <div className="flex justify-between">
                <span>No. Struk</span>
                <span className="font-semibold">{receipt.transactionNumber}</span>
              </div>
              <div className="flex justify-between">
                <span>Waktu</span>
                <span>{formatDateTimeId(receipt.createdAt)}</span>
              </div>
              {receipt.cashierName && (
                <div className="flex justify-between">
                  <span>Kasir</span>
                  <span>{receipt.cashierName}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Pelanggan</span>
                <span>{receipt.customerName || 'Pelanggan Umum'}</span>
              </div>
            </div>

            <div className="py-2.5 border-b border-dashed border-slate-300 space-y-2">
              {receipt.items.map((item, idx) => (
                <div key={idx}>
                  <div className="font-medium text-slate-900">{item.productName}</div>
                  <div className="flex justify-between text-[11px] text-slate-600">
                    <span>
                      {item.quantity} {item.unit} x {formatRupiah(item.unitPrice)}
                    </span>
                    <span className="text-slate-900 font-medium">{formatRupiah(item.lineTotal)}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="py-2.5 border-b border-dashed border-slate-300 space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatRupiah(receipt.subtotal)}</span>
              </div>
              {receipt.discountTotal > 0 && (
                <div className="flex justify-between">
                  <span>Diskon</span>
                  <span>-{formatRupiah(receipt.discountTotal)}</span>
                </div>
              )}
              {receipt.taxTotal > 0 && (
                <div className="flex justify-between">
                  <span>{business.taxName || 'PPN'} ({business.taxRate}%)</span>
                  <span>{formatRupiah(receipt.taxTotal)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-sm pt-1 border-t border-slate-200">
                <span>Total</span>
                <span>{formatRupiah(receipt.grandTotal)}</span>
              </div>
            </div>

            <div className="py-2.5 border-b border-dashed border-slate-300 space-y-1 text-[11px]">
              {receipt.payments.map((p, i) => (
                <div key={i} className="flex justify-between">
                  <span>Bayar ({p.paymentMethodName})</span>
                  <span>{formatRupiah(p.amount)}</span>
                </div>
              ))}
              {receipt.changeTotal > 0 && (
                <div className="flex justify-between font-semibold">
                  <span>Kembalian</span>
                  <span>{formatRupiah(receipt.changeTotal)}</span>
                </div>
              )}
            </div>

            {receipt.notes && (
              <div className="py-2 text-[11px] text-slate-600 border-b border-dashed border-slate-300">
                Catatan: {receipt.notes}
              </div>
            )}

            <div className="pt-3 text-center text-[11px] text-slate-600">
              {business.receiptFooter || 'Terima kasih atas kunjungan Anda'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
