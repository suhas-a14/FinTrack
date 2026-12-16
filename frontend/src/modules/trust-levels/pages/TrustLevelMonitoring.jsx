import { useEffect, useState } from 'react';
import { ArrowUpRight, Clock3, RefreshCw, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { trustLevelApi } from '../services/trustLevelApi.js';

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const formatDate = value => {
  if (!value) return '—';
  const date = new Date(value);
  return `${String(date.getDate()).padStart(2, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${date.getFullYear()}`;
};
const levelStyles = { Bronze: 'bronze', Silver: 'silver', Gold: 'gold' };

export default function TrustLevelMonitoring({ notify }) {
  const [levels, setLevels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = () => {
    setLoading(true);
    setError('');
    trustLevelApi.monitoring()
      .then(setLevels)
      .catch(err => { setError(err.message); notify?.(err.message); })
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  return <>
    <div className="page-title-row">
      <div><div className="eyebrow">CUSTOMER REPAYMENT HEALTH</div><h1>Trust level monitoring</h1><p className="muted">Track open credit by each customer’s current trust level.</p></div>
      <button className="button secondary" onClick={load} disabled={loading}><RefreshCw size={15}/>Refresh</button>
    </div>
    <div className="trust-monitor-intro"><ShieldCheck size={18}/><span>Only customers with outstanding credit appear here. Each row represents one credit transaction and keeps its original due date.</span></div>
    {error && <div className="form-error trust-monitor-error">Could not load repayment monitoring. {error}</div>}
    {loading && levels.length === 0 && <div className="panel empty-cell">Loading trust-level repayment data…</div>}
    <div className="trust-level-sections">
      {levels.map(level => {
        const outstanding = level.customers.reduce((sum, row) => sum + Number(row.outstandingAmount || 0), 0);
        return <section key={level.name} className={`panel trust-level-card ${levelStyles[level.name]}`}>
          <div className="trust-level-heading">
            <div><span className={`trust-chip ${levelStyles[level.name]}`}>{level.name}</span><h2>{level.name} customers</h2><p>Credit limit {currency.format(level.creditLimit)} <span>·</span> Repayment duration {level.repaymentDays} days</p></div>
            <div className="trust-level-summary"><b>{level.customers.length}</b><span>open {level.customers.length === 1 ? 'transaction' : 'transactions'}</span><strong>{currency.format(outstanding)}</strong><small>total outstanding</small></div>
          </div>
          <div className="table-scroll trust-monitor-table"><table><thead><tr><th>CUSTOMER NAME</th><th>PHONE NUMBER</th><th>OUTSTANDING</th><th>ORIGINAL DUE DATE</th><th>OVERDUE DAYS</th><th>PAYMENT STATUS</th><th>ACTION</th></tr></thead>
            <tbody>
              {level.customers.map(row => <tr key={row.transactionId}>
                <td><div className="table-person"><span className="avatar avatar-tiny">{row.customerName?.[0] || 'C'}</span><span><b>{row.customerName}</b><small>Credit {row.transactionId.slice(-7).toUpperCase()}</small></span></div></td>
                <td className="numeric-data">{row.phone || '—'}</td>
                <td className="amount-cell numeric-data">{currency.format(row.outstandingAmount)}</td>
                <td className="numeric-data">{formatDate(row.originalDueDate)}</td>
                <td className="numeric-data">{row.overdueDays ? row.overdueDays : '—'}</td>
                <td><span className={`status-chip ${row.paymentStatus === 'Overdue' ? 'overdue' : row.paymentStatus === 'Due Today' ? 'due-today' : 'pending'}`}>{row.paymentStatus}</span></td>
                <td><Link className="trust-action" to="/ledger">Open ledger <ArrowUpRight size={14}/></Link></td>
              </tr>)}
              {!loading && !level.customers.length && <tr><td colSpan="7" className="empty-cell">No customers with outstanding credit at this level.</td></tr>}
              {loading && <tr><td colSpan="7" className="empty-cell"><Clock3 size={15}/> Loading outstanding transactions…</td></tr>}
            </tbody>
          </table></div>
        </section>;
      })}
    </div>
  </>;
}
