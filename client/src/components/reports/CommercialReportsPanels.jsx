import React, { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { HorizontalComparisonList } from './ReportsCharts'

const formatINR = (v) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(v) || 0)

const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'

export const SalesReportsPanel = ({ data, page, onPageChange }) => {
  const [view, setView] = useState('register')
  if (!data) return null

  const summary = data.summary || {}
  const reg = data.register || { records: [], pagination: { page: 1, totalPages: 1, total: 0 } }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="card p-3.5"><p className="text-[11px] text-slate-500">Total Sales</p><p className="text-base font-bold text-slate-900 mt-0.5">{formatINR(summary.totalSales)}</p></div>
        <div className="card p-3.5"><p className="text-[11px] text-slate-500">Sales Returns</p><p className="text-base font-bold text-rose-700 mt-0.5">{formatINR(summary.salesReturns)}</p></div>
        <div className="card p-3.5"><p className="text-[11px] text-slate-500">Net Sales</p><p className="text-base font-bold text-navy-800 mt-0.5">{formatINR(summary.netSales)}</p></div>
        <div className="card p-3.5"><p className="text-[11px] text-slate-500">Paid Amount</p><p className="text-base font-bold text-emerald-700 mt-0.5">{formatINR(summary.paidAmount)}</p></div>
        <div className="card p-3.5"><p className="text-[11px] text-slate-500">Outstanding</p><p className="text-base font-bold text-amber-700 mt-0.5">{formatINR(summary.outstandingAmount)}</p></div>
        <div className="card p-3.5"><p className="text-[11px] text-slate-500">Invoices</p><p className="text-base font-bold text-slate-900 mt-0.5">{summary.totalInvoices || 0}</p></div>
      </div>

      <div className="card p-1.5 flex flex-wrap gap-1">
        {[
          { id: 'register', label: 'Sales Register' },
          { id: 'customers', label: 'Customer-wise Sales' },
          { id: 'products', label: 'Product-wise & Top Products' },
          { id: 'trends', label: 'Monthly / Quarterly / Yearly' },
          { id: 'docs', label: 'Orders, Quotes & Returns' },
        ].map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => setView(v.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${view === v.id ? 'bg-navy-800 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
          >
            {v.label}
          </button>
        ))}
      </div>

      {view === 'register' && (
        <div className="card overflow-hidden">
          <div className="md:hidden divide-y divide-slate-100">
            {reg.records.map((r) => (
              <div key={r._id} className="p-3.5 text-xs space-y-1">
                <div className="flex justify-between font-bold">
                  <span>{r.invoiceNumber}</span>
                  <span>{r.paymentStatus}</span>
                </div>
                <p className="font-medium text-slate-800">{r.customerName} · {formatDate(r.invoiceDate)}</p>
                <div className="flex justify-between">
                  <span>Total: <strong>{formatINR(r.grandTotal)}</strong></span>
                  <span>Due: <strong className="text-amber-700">{formatINR(r.balanceAmount)}</strong></span>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                <tr>
                  <th className="p-3">Invoice #</th>
                  <th className="p-3">Date</th>
                  <th className="p-3">Customer</th>
                  <th className="p-3 text-right">Subtotal</th>
                  <th className="p-3 text-right">Tax</th>
                  <th className="p-3 text-right">Total</th>
                  <th className="p-3 text-right">Paid</th>
                  <th className="p-3 text-right">Pending</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reg.records.length === 0 ? (
                  <tr><td colSpan={9} className="p-5 text-center text-slate-500">No invoices match the selected filters.</td></tr>
                ) : (
                  reg.records.map((r) => (
                    <tr key={r._id}>
                      <td className="p-3 font-mono font-semibold text-navy-800">{r.invoiceNumber}</td>
                      <td className="p-3">{formatDate(r.invoiceDate)}</td>
                      <td className="p-3 font-medium">{r.customerName}</td>
                      <td className="p-3 text-right tabular-nums">{formatINR(r.subtotal)}</td>
                      <td className="p-3 text-right tabular-nums">{formatINR(r.totalTax)}</td>
                      <td className="p-3 text-right font-semibold tabular-nums">{formatINR(r.grandTotal)}</td>
                      <td className="p-3 text-right text-emerald-700 tabular-nums">{formatINR(r.paidAmount)}</td>
                      <td className="p-3 text-right text-amber-700 tabular-nums">{formatINR(r.balanceAmount)}</td>
                      <td className="p-3 uppercase text-[11px] font-semibold">{r.paymentStatus}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span>Page {reg.pagination.page} of {reg.pagination.totalPages} · {reg.pagination.total} invoice(s)</span>
            <div className="flex gap-1.5">
              <button type="button" disabled={page <= 1} onClick={() => onPageChange(page - 1)} className="btn-secondary py-1 px-2.5 disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
              <button type="button" disabled={page >= reg.pagination.totalPages} onClick={() => onPageChange(page + 1)} className="btn-secondary py-1 px-2.5 disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
            </div>
          </div>
        </div>
      )}

      {view === 'customers' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="card overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                <tr><th className="p-3">Customer</th><th className="p-3 text-right">Invoices</th><th className="p-3 text-right">Sales</th><th className="p-3 text-right">Paid</th><th className="p-3 text-right">Due</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data.byCustomer || []).map((c, i) => (
                  <tr key={i}>
                    <td className="p-3 font-semibold">{c.customerName}</td>
                    <td className="p-3 text-right">{c.totalInvoices}</td>
                    <td className="p-3 text-right font-semibold">{formatINR(c.totalSales)}</td>
                    <td className="p-3 text-right text-emerald-700">{formatINR(c.paidAmount)}</td>
                    <td className="p-3 text-right text-amber-700">{formatINR(c.outstandingAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <HorizontalComparisonList
            title="Customer-wise Sales Comparison"
            subtitle="Top revenue customers in period"
            items={(data.byCustomer || []).slice(0, 6)}
            labelKey="customerName"
            valueKey="totalSales"
            barClass="bg-navy-800"
          />
        </div>
      )}

      {view === 'products' && (
        <div className="card overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
              <tr>
                <th className="p-3">SKU</th>
                <th className="p-3">Product</th>
                <th className="p-3 text-right">Sold Qty</th>
                <th className="p-3 text-right">Returned Qty</th>
                <th className="p-3 text-right">Net Qty</th>
                <th className="p-3 text-right">Avg Rate</th>
                <th className="p-3 text-right">Net Sales</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data.byProduct || []).map((p, i) => (
                <tr key={i}>
                  <td className="p-3 font-mono">{p.sku}</td>
                  <td className="p-3 font-semibold">{p.name}</td>
                  <td className="p-3 text-right">{p.quantitySold}</td>
                  <td className="p-3 text-right text-rose-600">{p.returnQty}</td>
                  <td className="p-3 text-right font-bold">{p.netQty}</td>
                  <td className="p-3 text-right">{formatINR(p.avgRate)}</td>
                  <td className="p-3 text-right font-bold text-navy-800">{formatINR(p.netSalesValue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {view === 'trends' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {[
            { title: 'Monthly Sales', rows: data.monthlyTrend || [] },
            { title: 'Quarterly Sales', rows: data.quarterlyTrend || [] },
            { title: 'Yearly & Salesperson', rows: data.yearlyTrend || [] },
          ].map((blk) => (
            <div key={blk.title} className="card p-4 space-y-2 text-xs">
              <h4 className="font-bold text-slate-900">{blk.title}</h4>
              {blk.rows.length === 0 ? (
                <p className="text-slate-500">No periods found.</p>
              ) : (
                blk.rows.map((r) => (
                  <div key={r.period} className="flex justify-between border-b border-slate-100 py-1.5">
                    <span className="font-medium">{r.period} ({r.invoices})</span>
                    <span className="font-bold">{formatINR(r.netSales)}</span>
                  </div>
                ))
              )}
            </div>
          ))}
        </div>
      )}

      {view === 'docs' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
          <div className="card p-4 space-y-2">
            <h4 className="font-bold">Sales Orders ({(data.orders || []).length})</h4>
            {(data.orders || []).slice(0, 8).map((o) => (
              <div key={o._id} className="flex justify-between border-b border-slate-100 py-1">
                <span>{o.orderNumber} · {o.customerName}</span>
                <strong>{formatINR(o.grandTotal)}</strong>
              </div>
            ))}
          </div>
          <div className="card p-4 space-y-2">
            <h4 className="font-bold">Quotations ({(data.quotations || []).length})</h4>
            {(data.quotations || []).slice(0, 8).map((q) => (
              <div key={q._id} className="flex justify-between border-b border-slate-100 py-1">
                <span>{q.invoiceNumber} · {q.customerName}</span>
                <strong>{formatINR(q.grandTotal)}</strong>
              </div>
            ))}
          </div>
          <div className="card p-4 space-y-2">
            <h4 className="font-bold">Sales Returns ({(data.returns || []).length})</h4>
            {(data.returns || []).slice(0, 8).map((rt) => (
              <div key={rt._id} className="flex justify-between border-b border-slate-100 py-1 text-rose-700">
                <span>{rt.invoiceNumber} · {rt.customerName}</span>
                <strong>{formatINR(rt.grandTotal)}</strong>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export const PurchaseReportsPanel = ({ data, page, onPageChange }) => {
  const [view, setView] = useState('register')
  if (!data) return null

  const summary = data.summary || {}
  const reg = data.register || { records: [], pagination: { page: 1, totalPages: 1, total: 0 } }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="card p-3.5"><p className="text-[11px] text-slate-500">Total Purchases</p><p className="text-base font-bold text-slate-900 mt-0.5">{formatINR(summary.totalPurchases)}</p></div>
        <div className="card p-3.5"><p className="text-[11px] text-slate-500">Purchase Returns</p><p className="text-base font-bold text-emerald-700 mt-0.5">{formatINR(summary.purchaseReturns)}</p></div>
        <div className="card p-3.5"><p className="text-[11px] text-slate-500">Net Purchases</p><p className="text-base font-bold text-navy-800 mt-0.5">{formatINR(summary.netPurchases)}</p></div>
        <div className="card p-3.5"><p className="text-[11px] text-slate-500">Paid to Vendors</p><p className="text-base font-bold text-emerald-700 mt-0.5">{formatINR(summary.paidAmount)}</p></div>
        <div className="card p-3.5"><p className="text-[11px] text-slate-500">Outstanding</p><p className="text-base font-bold text-rose-700 mt-0.5">{formatINR(summary.outstandingAmount)}</p></div>
        <div className="card p-3.5"><p className="text-[11px] text-slate-500">Supplier Bills</p><p className="text-base font-bold text-slate-900 mt-0.5">{summary.totalBills || 0}</p></div>
      </div>

      <div className="card p-1.5 flex flex-wrap gap-1">
        {[
          { id: 'register', label: 'Purchase Register' },
          { id: 'suppliers', label: 'Supplier-wise Purchases' },
          { id: 'products', label: 'Product-wise Purchases' },
          { id: 'trends', label: 'Monthly / Quarterly / Yearly' },
          { id: 'docs', label: 'PR, RFQ, PO, GRN & Returns' },
        ].map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => setView(v.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${view === v.id ? 'bg-navy-800 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
          >
            {v.label}
          </button>
        ))}
      </div>

      {view === 'register' && (
        <div className="card overflow-hidden">
          <div className="md:hidden divide-y divide-slate-100">
            {reg.records.map((r) => (
              <div key={r._id} className="p-3.5 text-xs space-y-1">
                <div className="flex justify-between font-bold">
                  <span>{r.billNumber}</span>
                  <span>{r.paymentStatus}</span>
                </div>
                <p className="font-medium text-slate-800">{r.supplierName} · {formatDate(r.billDate)}</p>
                <div className="flex justify-between">
                  <span>Total: <strong>{formatINR(r.grandTotal)}</strong></span>
                  <span>Due: <strong className="text-rose-700">{formatINR(r.balanceAmount)}</strong></span>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                <tr>
                  <th className="p-3">Bill #</th>
                  <th className="p-3">Date</th>
                  <th className="p-3">Supplier</th>
                  <th className="p-3">PO / GRN Ref</th>
                  <th className="p-3 text-right">Subtotal</th>
                  <th className="p-3 text-right">Tax</th>
                  <th className="p-3 text-right">Total</th>
                  <th className="p-3 text-right">Paid</th>
                  <th className="p-3 text-right">Pending</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reg.records.length === 0 ? (
                  <tr><td colSpan={10} className="p-5 text-center text-slate-500">No supplier bills match the selected filters.</td></tr>
                ) : (
                  reg.records.map((r) => (
                    <tr key={r._id}>
                      <td className="p-3 font-mono font-semibold text-navy-800">{r.billNumber}</td>
                      <td className="p-3">{formatDate(r.billDate)}</td>
                      <td className="p-3 font-medium">{r.supplierName}</td>
                      <td className="p-3 text-[11px] text-slate-500">{r.linkedPoNumber || '—'} / {r.linkedGrnNumber || '—'}</td>
                      <td className="p-3 text-right tabular-nums">{formatINR(r.subtotal)}</td>
                      <td className="p-3 text-right tabular-nums">{formatINR(r.totalTax)}</td>
                      <td className="p-3 text-right font-semibold tabular-nums">{formatINR(r.grandTotal)}</td>
                      <td className="p-3 text-right text-emerald-700 tabular-nums">{formatINR(r.paidAmount)}</td>
                      <td className="p-3 text-right text-rose-700 tabular-nums">{formatINR(r.balanceAmount)}</td>
                      <td className="p-3 uppercase text-[11px] font-semibold">{r.paymentStatus}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span>Page {reg.pagination.page} of {reg.pagination.totalPages} · {reg.pagination.total} bill(s)</span>
            <div className="flex gap-1.5">
              <button type="button" disabled={page <= 1} onClick={() => onPageChange(page - 1)} className="btn-secondary py-1 px-2.5 disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
              <button type="button" disabled={page >= reg.pagination.totalPages} onClick={() => onPageChange(page + 1)} className="btn-secondary py-1 px-2.5 disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
            </div>
          </div>
        </div>
      )}

      {view === 'suppliers' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="card overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                <tr><th className="p-3">Supplier</th><th className="p-3 text-right">Bills</th><th className="p-3 text-right">Purchases</th><th className="p-3 text-right">Paid</th><th className="p-3 text-right">Due</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data.bySupplier || []).map((s, i) => (
                  <tr key={i}>
                    <td className="p-3 font-semibold">{s.supplierName}</td>
                    <td className="p-3 text-right">{s.totalBills}</td>
                    <td className="p-3 text-right font-semibold">{formatINR(s.totalPurchaseValue)}</td>
                    <td className="p-3 text-right text-emerald-700">{formatINR(s.paidAmount)}</td>
                    <td className="p-3 text-right text-rose-700">{formatINR(s.outstandingAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <HorizontalComparisonList
            title="Supplier-wise Purchase Comparison"
            subtitle="Top procurement vendors"
            items={(data.bySupplier || []).slice(0, 6)}
            labelKey="supplierName"
            valueKey="totalPurchaseValue"
            barClass="bg-amber-600"
          />
        </div>
      )}

      {view === 'products' && (
        <div className="card overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
              <tr>
                <th className="p-3">SKU</th>
                <th className="p-3">Product</th>
                <th className="p-3 text-right">Purchased Qty</th>
                <th className="p-3 text-right">Returned Qty</th>
                <th className="p-3 text-right">Net Qty</th>
                <th className="p-3 text-right">Avg Rate</th>
                <th className="p-3 text-right">Net Purchase</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data.byProduct || []).map((p, i) => (
                <tr key={i}>
                  <td className="p-3 font-mono">{p.sku}</td>
                  <td className="p-3 font-semibold">{p.name}</td>
                  <td className="p-3 text-right">{p.purchasedQty}</td>
                  <td className="p-3 text-right text-emerald-700">{p.returnQty}</td>
                  <td className="p-3 text-right font-bold">{p.netQty}</td>
                  <td className="p-3 text-right">{formatINR(p.avgRate)}</td>
                  <td className="p-3 text-right font-bold text-navy-800">{formatINR(p.netPurchaseValue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {view === 'trends' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {[
            { title: 'Monthly Purchases', rows: data.monthlyTrend || [] },
            { title: 'Quarterly Purchases', rows: data.quarterlyTrend || [] },
            { title: 'Yearly Purchases', rows: data.yearlyTrend || [] },
          ].map((blk) => (
            <div key={blk.title} className="card p-4 space-y-2 text-xs">
              <h4 className="font-bold text-slate-900">{blk.title}</h4>
              {blk.rows.length === 0 ? (
                <p className="text-slate-500">No periods found.</p>
              ) : (
                blk.rows.map((r) => (
                  <div key={r.period} className="flex justify-between border-b border-slate-100 py-1.5">
                    <span className="font-medium">{r.period} ({r.bills})</span>
                    <span className="font-bold">{formatINR(r.netPurchases)}</span>
                  </div>
                ))
              )}
            </div>
          ))}
        </div>
      )}

      {view === 'docs' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <div className="card p-4 space-y-1.5">
            <h4 className="font-bold">Requisitions ({(data.requisitions || []).length}) &amp; RFQs ({(data.rfqs || []).length})</h4>
            {(data.requisitions || []).slice(0, 5).map((pr) => (
              <div key={pr._id} className="flex justify-between border-b border-slate-100 py-1">
                <span>{pr.prNumber} ({pr.status})</span>
                <strong>{formatINR(pr.grandTotal)}</strong>
              </div>
            ))}
          </div>
          <div className="card p-4 space-y-1.5">
            <h4 className="font-bold">Purchase Orders ({(data.purchaseOrders || []).length})</h4>
            {(data.purchaseOrders || []).slice(0, 6).map((po) => (
              <div key={po._id} className="flex justify-between border-b border-slate-100 py-1">
                <span>{po.poNumber} · {po.supplierName}</span>
                <strong>{formatINR(po.grandTotal)}</strong>
              </div>
            ))}
          </div>
          <div className="card p-4 space-y-1.5">
            <h4 className="font-bold">GRNs ({(data.grns || []).length}) &amp; Returns ({(data.returns || []).length})</h4>
            {(data.grns || []).slice(0, 5).map((g) => (
              <div key={g._id} className="flex justify-between border-b border-slate-100 py-1">
                <span>{g.grnNumber} · {g.supplierName}</span>
                <strong>{formatINR(g.grandTotal)}</strong>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
