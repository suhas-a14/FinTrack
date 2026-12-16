import { useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BarChart3, CalendarDays, FileClock } from 'lucide-react';
import { reportApi } from '../services/reportApi.js';

const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value || 0));
const todayValue = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; };
const asInputDate = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const displayDate = value => { if (!value) return '—'; const [year, month, day] = String(value).slice(0, 10).split('-'); return `${day}-${month}-${year}`; };
const dateKey = value => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return String(value);
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(value)).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
};
const dateLabel = value => { const [year, month, day] = dateKey(value).split('-'); return `${day}-${month}-${year}`; };
const presets = ['Today', 'Yesterday', 'Last 7 Days', 'Last 30 Days', 'This Month', 'Last Month', 'Custom Range'];

function shortcutRange(name) {
  const end = new Date(); end.setHours(0, 0, 0, 0);
  const start = new Date(end);
  if (name === 'Yesterday') { start.setDate(start.getDate() - 1); end.setDate(end.getDate() - 1); }
  if (name === 'Last 7 Days') start.setDate(start.getDate() - 6);
  if (name === 'Last 30 Days') start.setDate(start.getDate() - 29);
  if (name === 'This Month') start.setDate(1);
  if (name === 'Last Month') { start.setMonth(start.getMonth() - 1, 1); end.setDate(0); }
  return { startDate: asInputDate(start), endDate: asInputDate(end) };
}

function SummaryCard({ label, value, detail }) {
  return <article className="stat-card report-summary-card"><div className="stat-top"><span>{label}</span><BarChart3 size={16}/></div><div className="stat-value">{value}</div><div className="stat-foot">{detail}</div></article>;
}

function Table({ columns, rows, empty }) {
  return <div className="table-scroll custom-report-table"><table><thead><tr>{columns.map(column => <th key={column.label}>{column.label}</th>)}</tr></thead><tbody>
    {rows.map((row, index) => <tr key={row.id || row.transactionId || row.paymentId || `${row.customerId || 'row'}-${index}`}>{columns.map(column => <td key={column.label} className={column.numeric ? 'numeric-data' : ''}>{column.render ? column.render(row) : row[column.key] ?? '—'}</td>)}</tr>)}
    {!rows.length && <tr><td colSpan={columns.length} className="empty-cell">{empty}</td></tr>}
  </tbody></table></div>;
}

export default function CustomRangeReports({ notify }) {
  const [startDate, setStartDate] = useState(todayValue);
  const [endDate, setEndDate] = useState(todayValue);
  const [preset, setPreset] = useState('Custom Range');
  const [report, setReport] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const applyPreset = name => {
    setPreset(name);
    if (name !== 'Custom Range') {
      const range = shortcutRange(name);
      setStartDate(range.startDate); setEndDate(range.endDate);
    }
  };
  const reset = () => { const today = todayValue(); setStartDate(today); setEndDate(today); setPreset('Today'); setReport(null); setError(''); };
  const generate = async event => {
    event.preventDefault(); setError('');
    if (!startDate || !endDate) { setError('Choose both a start date and an end date to generate this report.'); return; }
    if (endDate < startDate) { setError('End date cannot be earlier than start date.'); return; }
    setLoading(true);
    try { setPage(1); setReport(await reportApi.customRange(startDate, endDate, 1)); }
    catch (err) { setReport(null); setError(err.message || 'The report could not be generated. Please try again.'); notify?.(err.message); }
    finally { setLoading(false); }
  };

  const changePage = async nextPage => {
    if (nextPage < 1 || !report || nextPage > report.pagination.totalPages) return;
    setLoading(true); setError('');
    try { setReport(await reportApi.customRange(startDate, endDate, nextPage)); setPage(nextPage); }
    catch (err) { setError(err.message || 'The report page could not be loaded.'); notify?.(err.message); }
    finally { setLoading(false); }
  };

  const summary = report?.summary;
  return <>
    <div className="page-title-row"><div><div className="eyebrow">YOUR BUSINESS, BY DATE</div><h1>Reports</h1><p className="muted">Choose a period to review sales, credit, collections, and current dues.</p></div></div>
    <section className="panel report-range-panel">
      <div className="report-range-title"><div><span className="eyebrow">REPORT PERIOD</span><h2>Choose a date range</h2></div><CalendarDays size={20}/></div>
      <div className="filter-row report-presets" aria-label="Date range shortcuts">{presets.map(name => <button type="button" key={name} className={`filter-chip ${preset === name ? 'selected' : ''}`} onClick={() => applyPreset(name)}>{name}</button>)}</div>
      <form className="report-range-form" onSubmit={generate}>
        <label>Start date<input type="date" value={startDate} max={endDate || undefined} onChange={event => { setStartDate(event.target.value); setPreset('Custom Range'); }}/><small>Selected: {displayDate(startDate)}</small></label>
        <label>End date<input type="date" value={endDate} min={startDate || undefined} onChange={event => { setEndDate(event.target.value); setPreset('Custom Range'); }}/><small>Selected: {displayDate(endDate)}</small></label>
        <div className="report-range-actions"><button className="button primary" disabled={loading}>{loading?<><span className="loading-spinner"/>Generating…</>:<><BarChart3 size={16}/>Generate report</>}</button><button className="button secondary" type="button" onClick={reset}>Reset</button></div>
      </form>
      {error && <div className="form-error report-error" role="alert">{error}</div>}
    </section>

    {report && <>
      <div className="report-generated-heading"><div><span className="eyebrow">REPORT RESULTS</span><h2>{displayDate(report.period.startDate)} – {displayDate(report.period.endDate)}</h2></div><span className="report-timezone">Calendar dates in {report.period.timezone}</span></div>
      <div className="filter-row" aria-label="Report detail pages"><span className="muted">Transaction details page {page} of {report.pagination.totalPages || 1}</span><button type="button" className="button secondary" disabled={loading || page <= 1} onClick={() => changePage(page - 1)}>Previous</button><button type="button" className="button secondary" disabled={loading || page >= report.pagination.totalPages} onClick={() => changePage(page + 1)}>Next</button></div>
      {!report.hasPeriodData && <div className="report-empty-notice" role="status"><FileClock size={17}/><span>No sales, credit, or payment activity was found for this period. Current outstanding balances below include historical transactions.</span></div>}
      <section className="stat-grid report-summary-grid">
        <SummaryCard label="Total sales" value={money(summary.totalSales)} detail={`${report.sales.count} sales in this period`}/>
        <SummaryCard label="Total credit issued" value={money(summary.totalCreditIssued)} detail={`${report.credits.count} credit transactions`}/>
        <SummaryCard label="Payments collected" value={money(summary.totalPaymentsCollected)} detail={`${report.payments.count} payments received`}/>
        <SummaryCard label="Outstanding credit" value={money(summary.totalOutstandingCredit)} detail={`As of ${displayDate(report.outstanding.asOf)}`}/>
        <SummaryCard label="Transactions" value={summary.transactionCount.toLocaleString('en-IN')} detail="Sales, credits, and payments"/>
        <SummaryCard label="Customers served" value={summary.customersServed.toLocaleString('en-IN')} detail="Unique customers in activity"/>
      </section>

      <section className="panel custom-report-section"><div className="custom-report-section-heading"><div><span className="eyebrow">A · SALES REPORT</span><h2>Sales activity</h2><p>Total {money(report.sales.total)} across {report.sales.count} sales</p></div><div className="report-highlight"><small>Average daily sales</small><b>{money(report.sales.averageDailySales)}</b></div></div>
        <div className="report-sales-meta"><span>Highest sales day: <b>{report.sales.highestSalesDay ? `${dateLabel(report.sales.highestSalesDay.date)} · ${money(report.sales.highestSalesDay.total)}` : 'No sales'}</b></span><span>Days in range: <b>{report.sales.dailyBreakdown.length}</b></span></div>
        <div className="custom-report-chart">{report.sales.dailyBreakdown.length > 0 && <ResponsiveContainer width="100%" height="100%"><AreaChart data={report.sales.dailyBreakdown} margin={{ top: 10, right: 12, left: 5, bottom: 0 }}><defs><linearGradient id="rangeSalesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#42a77b" stopOpacity={0.22}/><stop offset="95%" stopColor="#42a77b" stopOpacity={0}/></linearGradient></defs><CartesianGrid vertical={false} stroke="#edf1ed" strokeDasharray="4 6"/><XAxis dataKey="date" axisLine={false} tickLine={false} minTickGap={24} tick={{ fill: '#8c9990', fontSize: 10 }} tickFormatter={dateLabel}/><YAxis axisLine={false} tickLine={false} width={78} tick={{ fill: '#8c9990', fontSize: 10 }} tickFormatter={value => money(value)}/><Tooltip formatter={value => money(value)} labelFormatter={dateLabel}/><Area type="monotone" dataKey="total" name="Sales" stroke="#26845d" strokeWidth={2.5} fill="url(#rangeSalesFill)"/></AreaChart></ResponsiveContainer>}</div>
        <Table columns={[{label:'DATE',render:row=>dateLabel(row.saleDate)},{label:'CUSTOMER',key:'customerName'},{label:'TYPE',key:'saleType'},{label:'DESCRIPTION',render:row=>row.description||'—'},{label:'AMOUNT',numeric:true,render:row=>money(row.amount)}]} rows={report.sales.transactions} empty="No sales in the selected period."/>
      </section>

      <section className="panel custom-report-section"><div className="custom-report-section-heading"><div><span className="eyebrow">B · CREDIT REPORT</span><h2>Credit issued</h2><p>Total {money(report.credits.total)} across {report.credits.count} credit transactions</p></div></div>
        <h3 className="custom-report-subheading">Customer-wise credit issued</h3><Table columns={[{label:'CUSTOMER',key:'customerName'},{label:'PHONE',key:'phone'},{label:'TRANSACTIONS',key:'count',numeric:true},{label:'TOTAL CREDIT',numeric:true,render:row=>money(row.total)}]} rows={report.credits.customerWise} empty="No credit was issued in this period."/>
        <h3 className="custom-report-subheading">Credit transaction details</h3><Table columns={[{label:'DATE',render:row=>dateLabel(row.transactionDate)},{label:'CUSTOMER',key:'customerName'},{label:'TRANSACTION ID',render:row=>row.transactionId.slice(-8).toUpperCase()},{label:'CREDIT ISSUED',numeric:true,render:row=>money(row.creditAmount)},{label:'REMAINING',numeric:true,render:row=>money(row.remainingBalance)},{label:'DUE DATE',render:row=>dateLabel(row.dueDate)},{label:'TRUST LEVEL',key:'trustLevel'}]} rows={report.credits.transactions} empty="No credit transactions in the selected period."/>
      </section>

      <section className="panel custom-report-section"><div className="custom-report-section-heading"><div><span className="eyebrow">C · PAYMENT COLLECTION REPORT</span><h2>Payments collected</h2><p>Total {money(report.payments.total)} across {report.payments.count} payments</p></div></div>
        <h3 className="custom-report-subheading">Customer-wise collections</h3><Table columns={[{label:'CUSTOMER',key:'customerName'},{label:'PHONE',key:'phone'},{label:'PAYMENTS',key:'count',numeric:true},{label:'TOTAL COLLECTED',numeric:true,render:row=>money(row.total)}]} rows={report.payments.customerWise} empty="No payments were collected in this period."/>
        <h3 className="custom-report-subheading">Payment details</h3><Table columns={[{label:'PAYMENT DATE',render:row=>dateLabel(row.paymentDate)},{label:'CUSTOMER',key:'customerName'},{label:'AMOUNT',numeric:true,render:row=>money(row.amount)},{label:'METHOD',key:'paymentMethod'},{label:'CREDIT TRANSACTION',render:row=>row.creditTransaction?.transactionId.slice(-8).toUpperCase()||'—'},{label:'DESCRIPTION',render:row=>row.description||'—'}]} rows={report.payments.transactions} empty="No payment transactions in the selected period."/>
      </section>

      <section className="panel custom-report-section"><div className="custom-report-section-heading"><div><span className="eyebrow">D · OUTSTANDING CREDIT REPORT</span><h2>Open balances</h2><p>Current remaining balance across all historical transactions: {money(report.outstanding.total)}</p></div></div>
        <div className="outstanding-summary-strip"><div><small>Outstanding created during selected period</small><b>{money(report.outstanding.createdDuringPeriod)}</b></div><div><small>Overdue now</small><b className="text-red">{money(report.outstanding.overdueTotal)}</b></div><div><small>Upcoming / due today</small><b>{money(report.outstanding.upcomingTotal)}</b></div></div>
        <h3 className="custom-report-subheading">Customer-wise outstanding</h3><Table columns={[{label:'CUSTOMER',key:'customerName'},{label:'PHONE',key:'phone'},{label:'TRUST LEVEL',key:'trustLevel'},{label:'OPEN TRANSACTIONS',key:'transactionCount',numeric:true},{label:'OVERDUE',numeric:true,render:row=>money(row.overdueAmount)},{label:'UPCOMING',numeric:true,render:row=>money(row.upcomingAmount)},{label:'TOTAL OUTSTANDING',numeric:true,render:row=>money(row.totalOutstanding)}]} rows={report.outstanding.customerWise} empty="There is no outstanding credit."/>
        <h3 className="custom-report-subheading">Outstanding transaction due dates</h3><Table columns={[{label:'CUSTOMER',key:'customerName'},{label:'PHONE',key:'phone'},{label:'OUTSTANDING',numeric:true,render:row=>money(row.remainingBalance)},{label:'CURRENT DUE DATE',render:row=>dateLabel(row.dueDate)},{label:'STATUS',render:row=>dateKey(row.dueDate) < report.outstanding.asOf ? 'Overdue' : 'Upcoming'},{label:'CURRENT TRUST LEVEL',key:'trustLevel'},{label:'TRANSACTION',render:row=>row.transactionId.slice(-8).toUpperCase()}]} rows={[...report.outstanding.overdueTransactions,...report.outstanding.upcomingTransactions]} empty="There are no open credit transactions."/>
      </section>
    </>}
  </>;
}
