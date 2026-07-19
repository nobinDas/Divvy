import { useMemo, useRef, useState } from 'react';
import { db } from '../db.js';
import { formatUSD, todayISO } from '../money.js';
import {
  buildPayers,
  buildShares,
  payerSumCents,
  shareSumCents,
  validateExpense,
} from '../expenseLogic.js';
import { compressReceipt } from '../images.js';
import { Modal, Avatar, MoneyInput } from './ui.jsx';

export default function ExpenseForm({ trip, expense, receipt, onClose, onSaved }) {
  const editing = Boolean(expense);
  const participants = trip.participants;

  const [title, setTitle] = useState(expense?.title ?? '');
  const [description, setDescription] = useState(expense?.description ?? '');
  const [amountCents, setAmountCents] = useState(expense?.amountCents ?? 0);
  const [date, setDate] = useState(expense?.date ?? todayISO());

  // --- Payers ---
  const [multiPayer, setMultiPayer] = useState(
    expense ? expense.payers.length > 1 : false
  );
  const [singlePayer, setSinglePayer] = useState(
    expense?.payers[0]?.name ?? participants[0]
  );
  const [payerAmounts, setPayerAmounts] = useState(() => {
    const map = {};
    if (expense && expense.payers.length > 1) {
      for (const p of expense.payers) map[p.name] = p.amountCents;
    }
    return map;
  });

  // --- Split ---
  // 'all' = everyone equally, 'subset' = chosen people equally, 'amounts' = exact shares
  const [splitMode, setSplitMode] = useState(expense?.splitMode ?? 'all');
  const [splitSelected, setSplitSelected] = useState(() => {
    if (expense && expense.splitMode !== 'all')
      return new Set(expense.shares.map((s) => s.name));
    return new Set(participants);
  });
  const [shareAmounts, setShareAmounts] = useState(() => {
    const map = {};
    if (expense && expense.splitMode === 'amounts') {
      for (const s of expense.shares) map[s.name] = s.amountCents;
    }
    return map;
  });

  // --- Receipt ---
  const [receiptPreview, setReceiptPreview] = useState(() =>
    receipt ? URL.createObjectURL(receipt.full) : null
  );
  const [newReceiptFile, setNewReceiptFile] = useState(null);
  const [receiptRemoved, setReceiptRemoved] = useState(false);
  const cameraInput = useRef(null);
  const galleryInput = useRef(null);

  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const payerSum = useMemo(
    () => payerSumCents(participants, payerAmounts),
    [payerAmounts, participants]
  );
  const shareSum = useMemo(
    () => shareSumCents(splitSelected, shareAmounts),
    [shareAmounts, splitSelected]
  );

  const pickReceipt = (file) => {
    if (!file) return;
    if (receiptPreview) URL.revokeObjectURL(receiptPreview);
    setNewReceiptFile(file);
    setReceiptRemoved(false);
    setReceiptPreview(URL.createObjectURL(file));
  };

  const clearReceipt = () => {
    if (receiptPreview) URL.revokeObjectURL(receiptPreview);
    setReceiptPreview(null);
    setNewReceiptFile(null);
    setReceiptRemoved(true);
  };

  const toggleSplit = (name) => {
    setSplitSelected((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const validate = () => {
    const errs = validateExpense({
      title,
      amountCents,
      multiPayer,
      participants,
      payerAmounts,
      splitMode,
      splitSelected,
      shareAmounts,
    });
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const save = async () => {
    if (!validate() || saving) return;
    setSaving(true);
    try {
      const payers = buildPayers({
        multiPayer,
        participants,
        payerAmounts,
        singlePayer,
        amountCents,
      });
      const shares = buildShares({
        splitMode,
        participants,
        splitSelected,
        shareAmounts,
        amountCents,
      });

      const record = {
        tripId: trip.id,
        title: title.trim(),
        description: description.trim(),
        amountCents,
        date,
        payers,
        splitMode,
        shares,
      };

      let expenseId = expense?.id;
      if (editing) {
        await db.expenses.update(expenseId, record);
      } else {
        expenseId = await db.expenses.add(record);
      }

      if (newReceiptFile) {
        const { full, thumb } = await compressReceipt(newReceiptFile);
        await db.receipts.where('expenseId').equals(expenseId).delete();
        await db.receipts.add({ expenseId, full, thumb });
      } else if (receiptRemoved && editing) {
        await db.receipts.where('expenseId').equals(expenseId).delete();
      }

      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={editing ? 'Edit expense' : 'Add expense'} onClose={onClose} wide>
      <label className="field">
        <span className="field-label">Title *</span>
        <input
          type="text"
          value={title}
          placeholder="e.g. Dinner at the lodge"
          onChange={(e) => setTitle(e.target.value)}
          autoFocus={!editing}
        />
        {errors.title && <span className="error-text">{errors.title}</span>}
      </label>

      <label className="field">
        <span className="field-label">Description</span>
        <input
          type="text"
          value={description}
          placeholder="Optional note"
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>

      <div className="field-row">
        <label className="field">
          <span className="field-label">Amount (USD) *</span>
          <MoneyInput cents={amountCents} onCents={setAmountCents} />
        </label>
        <label className="field">
          <span className="field-label">Date</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>
      {errors.amount && <p className="error-text">{errors.amount}</p>}

      {/* ---- Who paid ---- */}
      <div className="section-card">
        <div className="section-head">
          <span className="field-label">Who paid?</span>
          <label className="toggle-label">
            <input
              type="checkbox"
              checked={multiPayer}
              onChange={(e) => setMultiPayer(e.target.checked)}
            />
            Multiple payers
          </label>
        </div>

        {!multiPayer ? (
          <div className="chip-row selectable">
            {participants.map((p, i) => (
              <button
                key={p}
                className={`chip choice${singlePayer === p ? ' selected' : ''}`}
                onClick={() => setSinglePayer(p)}
              >
                <Avatar name={p} index={i} size={20} />
                {p}
              </button>
            ))}
          </div>
        ) : (
          <div className="amount-rows">
            {participants.map((p, i) => (
              <div className="amount-row" key={p}>
                <Avatar name={p} index={i} size={26} />
                <span className="amount-row-name">{p}</span>
                <MoneyInput
                  cents={payerAmounts[p] ?? 0}
                  onCents={(c) =>
                    setPayerAmounts((prev) => ({ ...prev, [p]: c }))
                  }
                />
              </div>
            ))}
            <div className="sum-line">
              Total entered: <strong>{formatUSD(payerSum)}</strong> of{' '}
              {formatUSD(amountCents)}
            </div>
          </div>
        )}
        {errors.payers && <p className="error-text">{errors.payers}</p>}
      </div>

      {/* ---- Split among ---- */}
      <div className="section-card">
        <span className="field-label">Split among</span>
        <div className="segmented small-seg">
          <button
            className={splitMode === 'all' ? 'active' : ''}
            onClick={() => setSplitMode('all')}
          >
            Everyone
          </button>
          <button
            className={splitMode === 'subset' ? 'active' : ''}
            onClick={() => {
              setSplitMode('subset');
              setSplitSelected(new Set(participants));
            }}
          >
            Some people
          </button>
          <button
            className={splitMode === 'amounts' ? 'active' : ''}
            onClick={() => {
              setSplitMode('amounts');
              setSplitSelected(new Set(participants));
            }}
          >
            Exact amounts
          </button>
        </div>

        {splitMode === 'all' && (
          <p className="hint-text">
            Split equally among all {participants.length} participants
            {amountCents > 0 &&
              ` — about ${formatUSD(Math.round(amountCents / participants.length))} each.`}
          </p>
        )}

        {splitMode === 'subset' && (
          <div className="chip-row selectable">
            {participants.map((p, i) => (
              <button
                key={p}
                className={`chip choice${splitSelected.has(p) ? ' selected' : ''}`}
                onClick={() => toggleSplit(p)}
              >
                <Avatar name={p} index={i} size={20} />
                {p}
              </button>
            ))}
          </div>
        )}

        {splitMode === 'amounts' && (
          <div className="amount-rows">
            {participants.map((p, i) => (
              <div
                className={`amount-row${splitSelected.has(p) ? '' : ' muted'}`}
                key={p}
              >
                <label className="amount-row-check">
                  <input
                    type="checkbox"
                    checked={splitSelected.has(p)}
                    onChange={() => toggleSplit(p)}
                  />
                </label>
                <Avatar name={p} index={i} size={26} />
                <span className="amount-row-name">{p}</span>
                <MoneyInput
                  cents={shareAmounts[p] ?? 0}
                  disabled={!splitSelected.has(p)}
                  onCents={(c) =>
                    setShareAmounts((prev) => ({ ...prev, [p]: c }))
                  }
                />
              </div>
            ))}
            <div className="sum-line">
              Total entered: <strong>{formatUSD(shareSum)}</strong> of{' '}
              {formatUSD(amountCents)}
            </div>
          </div>
        )}
        {errors.split && <p className="error-text">{errors.split}</p>}
      </div>

      {/* ---- Receipt ---- */}
      <div className="section-card">
        <span className="field-label">Receipt photo</span>
        {receiptPreview ? (
          <div className="receipt-preview">
            <img src={receiptPreview} alt="Receipt preview" />
            <button className="pill-btn ghost small" onClick={clearReceipt}>
              Remove
            </button>
          </div>
        ) : (
          <div className="receipt-buttons">
            <button
              className="pill-btn tonal"
              onClick={() => cameraInput.current?.click()}
            >
              📷 Camera
            </button>
            <button
              className="pill-btn tonal"
              onClick={() => galleryInput.current?.click()}
            >
              🖼️ Gallery
            </button>
          </div>
        )}
        <input
          ref={cameraInput}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={(e) => pickReceipt(e.target.files?.[0])}
        />
        <input
          ref={galleryInput}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => pickReceipt(e.target.files?.[0])}
        />
      </div>

      <div className="modal-actions">
        <button className="pill-btn ghost" onClick={onClose}>
          Cancel
        </button>
        <button className="pill-btn primary" onClick={save} disabled={saving}>
          {saving ? 'Saving…' : editing ? 'Save changes' : 'Add expense'}
        </button>
      </div>
    </Modal>
  );
}
