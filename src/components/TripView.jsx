import { useCallback, useEffect, useMemo, useState } from 'react';
import { db, deleteExpenseDeep } from '../db.js';
import { formatUSD, fmtDate } from '../money.js';
import { computeTotals, simplifyDebts } from '../settlement.js';
import { buildTripPdf, shareOrDownloadPdf } from '../pdf.js';
import { Avatar, EmptyState, Modal, ThemeToggle } from './ui.jsx';
import TripForm from './TripForm.jsx';
import ExpenseForm from './ExpenseForm.jsx';

function payersLabel(expense) {
  if (!expense.payers?.length) return '—';
  if (expense.payers.length === 1) return expense.payers[0].name;
  return expense.payers.map((p) => p.name).join(' + ');
}

export default function TripView({ trip, onBack, onTripsChanged }) {
  const [expenses, setExpenses] = useState([]);
  const [receipts, setReceipts] = useState(new Map()); // expenseId -> receipt record
  const [thumbUrls, setThumbUrls] = useState(new Map()); // expenseId -> object URL
  const [tab, setTab] = useState('expenses');
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [editExpense, setEditExpense] = useState(null);
  const [showTripForm, setShowTripForm] = useState(false);
  const [viewReceipt, setViewReceipt] = useState(null); // { url, title }
  const [showExport, setShowExport] = useState(false);
  const [includeReceipts, setIncludeReceipts] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [armedDelete, setArmedDelete] = useState(null);

  const reload = useCallback(async () => {
    const list = await db.expenses.where('tripId').equals(trip.id).toArray();
    list.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id));
    const ids = list.map((e) => e.id);
    const recs = await db.receipts.where('expenseId').anyOf(ids).toArray();
    setExpenses(list);
    setReceipts(new Map(recs.map((r) => [r.expenseId, r])));
    setThumbUrls((prev) => {
      for (const url of prev.values()) URL.revokeObjectURL(url);
      return new Map(recs.map((r) => [r.expenseId, URL.createObjectURL(r.thumb)]));
    });
  }, [trip.id]);

  useEffect(() => {
    reload();
  }, [reload]);

  useEffect(
    () => () => {
      for (const url of thumbUrls.values()) URL.revokeObjectURL(url);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const totalCents = useMemo(
    () => expenses.reduce((sum, e) => sum + (e.amountCents || 0), 0),
    [expenses]
  );
  const totals = useMemo(
    () => computeTotals(trip.participants, expenses),
    [trip.participants, expenses]
  );
  const transfers = useMemo(() => simplifyDebts(totals), [totals]);
  const usedNames = useMemo(() => {
    const s = new Set();
    for (const e of expenses) {
      for (const p of e.payers ?? []) s.add(p.name);
      for (const sh of e.shares ?? []) s.add(sh.name);
    }
    return s;
  }, [expenses]);

  const removeExpense = async (id) => {
    await deleteExpenseDeep(id);
    setArmedDelete(null);
    reload();
  };

  const openReceipt = (expense) => {
    const rec = receipts.get(expense.id);
    if (!rec) return;
    setViewReceipt({ url: URL.createObjectURL(rec.full), title: expense.title });
  };

  const closeReceipt = () => {
    if (viewReceipt) URL.revokeObjectURL(viewReceipt.url);
    setViewReceipt(null);
  };

  const exportPdf = async () => {
    setExporting(true);
    try {
      const receiptList = expenses
        .filter((e) => receipts.has(e.id))
        .map((e) => ({
          label: `${e.title} — ${fmtDate(e.date)} — ${formatUSD(e.amountCents)}`,
          thumb: receipts.get(e.id).full,
        }));
      const doc = await buildTripPdf({
        trip,
        expenses: [...expenses].reverse(), // chronological in the PDF
        totals,
        transfers,
        includeReceipts,
        receipts: receiptList,
      });
      const slug = trip.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      await shareOrDownloadPdf(doc, `${slug || 'trip'}-summary.pdf`);
      setShowExport(false);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="app-shell">
      <header className="top-bar">
        <button className="icon-btn" onClick={onBack} aria-label="Back to trips">
          ←
        </button>
        <div className="top-bar-title">{trip.name}</div>
        <ThemeToggle />
        <button
          className="icon-btn"
          onClick={() => setShowTripForm(true)}
          aria-label="Edit trip"
          title="Edit trip"
        >
          ✎
        </button>
        <button
          className="icon-btn"
          onClick={() => setShowExport(true)}
          aria-label="Export PDF"
          title="Export PDF"
        >
          ⇪
        </button>
      </header>

      <main className="content">
        <div className="card summary-card">
          <div className="summary-total">
            <span className="summary-label">Total spent</span>
            <span className="summary-amount">{formatUSD(totalCents)}</span>
          </div>
          <div className="chip-row">
            {trip.participants.map((p, i) => (
              <span className="chip" key={p}>
                <Avatar name={p} index={i} size={20} />
                {p}
              </span>
            ))}
          </div>
        </div>

        <div className="segmented" role="tablist">
          <button
            role="tab"
            aria-selected={tab === 'expenses'}
            className={tab === 'expenses' ? 'active' : ''}
            onClick={() => setTab('expenses')}
          >
            Expenses
          </button>
          <button
            role="tab"
            aria-selected={tab === 'balances'}
            className={tab === 'balances' ? 'active' : ''}
            onClick={() => setTab('balances')}
          >
            Balances
          </button>
          <button
            role="tab"
            aria-selected={tab === 'settle'}
            className={tab === 'settle' ? 'active' : ''}
            onClick={() => setTab('settle')}
          >
            Settle up
          </button>
        </div>

        {/* ---- Expenses tab ---- */}
        {tab === 'expenses' && (
          <div className="expense-list">
            {expenses.length === 0 && (
              <EmptyState
                icon="🧾"
                title="No expenses yet"
                hint="Tap “Add expense” below to log the first one."
              />
            )}
            {expenses.map((e) => (
              <div className="card expense-card" key={e.id}>
                <button
                  className="expense-main"
                  onClick={() => {
                    setEditExpense(e);
                    setShowExpenseForm(true);
                  }}
                >
                  <div className="expense-text">
                    <div className="expense-title">{e.title}</div>
                    <div className="expense-meta">
                      {fmtDate(e.date)} · {payersLabel(e)} paid
                      {(e.shares?.length ?? 0) > 0 &&
                        e.shares.length < trip.participants.length &&
                        ` · split ${e.shares.length} ways`}
                    </div>
                    {e.description && (
                      <div className="expense-desc">{e.description}</div>
                    )}
                  </div>
                  <div className="expense-amount">{formatUSD(e.amountCents)}</div>
                </button>
                <div className="expense-side">
                  {thumbUrls.has(e.id) && (
                    <button
                      className="thumb-btn"
                      onClick={() => openReceipt(e)}
                      aria-label="View receipt"
                    >
                      <img src={thumbUrls.get(e.id)} alt="Receipt thumbnail" />
                    </button>
                  )}
                  {armedDelete === e.id ? (
                    <button
                      className="pill-btn danger small"
                      onClick={() => removeExpense(e.id)}
                      onBlur={() => setArmedDelete(null)}
                    >
                      Delete?
                    </button>
                  ) : (
                    <button
                      className="pill-btn ghost small"
                      onClick={() => setArmedDelete(e.id)}
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ---- Balances tab ---- */}
        {tab === 'balances' && (
          <div className="card">
            {totals.map((t, i) => (
              <div className="balance-row" key={t.name}>
                <Avatar name={t.name} index={i} />
                <div className="balance-text">
                  <div className="balance-name">{t.name}</div>
                  <div className="balance-meta">
                    paid {formatUSD(t.paid)} · share {formatUSD(t.share)}
                  </div>
                </div>
                <div
                  className={`balance-amount ${
                    t.net > 0 ? 'pos' : t.net < 0 ? 'neg' : 'zero'
                  }`}
                >
                  {t.net > 0 ? '+' : ''}
                  {formatUSD(t.net)}
                </div>
              </div>
            ))}
            <p className="hint-text balance-hint">
              Green is owed money · red owes money
            </p>
          </div>
        )}

        {/* ---- Settle up tab ---- */}
        {tab === 'settle' && (
          <div className="card">
            {transfers.length === 0 ? (
              <EmptyState
                icon="✅"
                title="All settled"
                hint={
                  expenses.length === 0
                    ? 'Add expenses to see who owes whom.'
                    : 'Everyone is even — no payments needed.'
                }
              />
            ) : (
              <>
                <p className="hint-text">
                  {transfers.length} payment{transfers.length > 1 ? 's' : ''} settle
                  {transfers.length > 1 ? '' : 's'} everything:
                </p>
                {transfers.map((t, i) => (
                  <div className="settle-row" key={i}>
                    <span className="settle-from">{t.from}</span>
                    <span className="settle-arrow">pays →</span>
                    <span className="settle-to">{t.to}</span>
                    <span className="settle-amount">{formatUSD(t.cents)}</span>
                  </div>
                ))}
              </>
            )}
          </div>
        )}
      </main>

      <div className="bottom-bar">
        <button
          className="pill-btn primary fab"
          onClick={() => {
            setEditExpense(null);
            setShowExpenseForm(true);
          }}
        >
          + Add expense
        </button>
      </div>

      {showExpenseForm && (
        <ExpenseForm
          trip={trip}
          expense={editExpense}
          receipt={editExpense ? receipts.get(editExpense.id) : null}
          onClose={() => setShowExpenseForm(false)}
          onSaved={reload}
        />
      )}

      {showTripForm && (
        <TripForm
          trip={trip}
          usedNames={usedNames}
          onClose={() => setShowTripForm(false)}
          onSaved={onTripsChanged}
        />
      )}

      {viewReceipt && (
        <div className="receipt-fullscreen" onClick={closeReceipt}>
          <img src={viewReceipt.url} alt={`Receipt for ${viewReceipt.title}`} />
          <div className="receipt-fullscreen-caption">{viewReceipt.title} — tap to close</div>
        </div>
      )}

      {showExport && (
        <Modal title="Export trip summary" onClose={() => setShowExport(false)}>
          <p className="hint-text">
            Creates a PDF with all expenses, balances, and the settle-up plan.
            It opens your share sheet when available, or downloads the file.
          </p>
          <label className="toggle-label export-toggle">
            <input
              type="checkbox"
              checked={includeReceipts}
              onChange={(e) => setIncludeReceipts(e.target.checked)}
              disabled={receipts.size === 0}
            />
            Include receipt photos {receipts.size === 0 && '(none attached)'}
          </label>
          <div className="modal-actions">
            <button className="pill-btn ghost" onClick={() => setShowExport(false)}>
              Cancel
            </button>
            <button className="pill-btn primary" onClick={exportPdf} disabled={exporting}>
              {exporting ? 'Building PDF…' : 'Export PDF'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
