// Data-layer tests against a fake IndexedDB (fake-indexeddb) — verifies the
// Dexie schema and the cascade-delete helpers without a browser.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db, deleteExpenseDeep, deleteTripDeep } from '../../src/db.js';

function makeExpense(tripId, title, amountCents = 1000) {
  return {
    tripId,
    title,
    description: '',
    amountCents,
    date: '2026-07-19',
    payers: [{ name: 'Ana', amountCents }],
    splitMode: 'all',
    shares: [{ name: 'Ana', amountCents }],
  };
}

const blob = (text) => new Blob([text], { type: 'image/jpeg' });

beforeEach(async () => {
  await Promise.all([db.trips.clear(), db.expenses.clear(), db.receipts.clear()]);
});

describe('persistence schema', () => {
  it('stores and reads back a trip with participants', async () => {
    const id = await db.trips.add({
      name: 'Tahoe',
      participants: ['Ana', 'Ben'],
      createdAt: Date.now(),
    });
    const trip = await db.trips.get(id);
    expect(trip.name).toBe('Tahoe');
    expect(trip.participants).toEqual(['Ana', 'Ben']);
  });

  it('stores an expense linked to its trip and queries by tripId', async () => {
    const tripId = await db.trips.add({ name: 'T', participants: ['Ana'], createdAt: 1 });
    await db.expenses.add(makeExpense(tripId, 'Lunch'));
    await db.expenses.add(makeExpense(tripId + 999, 'Other trip lunch'));
    const list = await db.expenses.where('tripId').equals(tripId).toArray();
    expect(list).toHaveLength(1);
    expect(list[0].title).toBe('Lunch');
  });

  it('stores a receipt blob linked to the correct expense and reads it back intact', async () => {
    const e1 = await db.expenses.add(makeExpense(1, 'With photo'));
    const e2 = await db.expenses.add(makeExpense(1, 'Other'));
    await db.receipts.add({ expenseId: e1, full: blob('FULL-IMAGE-BYTES'), thumb: blob('THUMB') });
    const forE1 = await db.receipts.where('expenseId').equals(e1).toArray();
    const forE2 = await db.receipts.where('expenseId').equals(e2).toArray();
    expect(forE1).toHaveLength(1);
    expect(forE2).toHaveLength(0);
    expect(await forE1[0].full.text()).toBe('FULL-IMAGE-BYTES');
  });

  it('an expense without a photo simply has no receipt row (photo optional)', async () => {
    const id = await db.expenses.add(makeExpense(1, 'No photo'));
    expect(await db.receipts.where('expenseId').equals(id).count()).toBe(0);
  });
});

describe('cascade deletes (no orphaned blobs)', () => {
  it('deleteExpenseDeep removes the expense AND its receipt, leaving others untouched', async () => {
    const keep = await db.expenses.add(makeExpense(1, 'Keep'));
    const kill = await db.expenses.add(makeExpense(1, 'Kill'));
    await db.receipts.add({ expenseId: keep, full: blob('a'), thumb: blob('b') });
    await db.receipts.add({ expenseId: kill, full: blob('c'), thumb: blob('d') });

    await deleteExpenseDeep(kill);

    expect(await db.expenses.get(kill)).toBeUndefined();
    expect(await db.receipts.where('expenseId').equals(kill).count()).toBe(0);
    expect(await db.expenses.get(keep)).toBeDefined();
    expect(await db.receipts.where('expenseId').equals(keep).count()).toBe(1);
  });

  it('deleteTripDeep removes the trip, all its expenses, and all their receipts — other trips survive', async () => {
    const t1 = await db.trips.add({ name: 'Doomed', participants: ['A'], createdAt: 1 });
    const t2 = await db.trips.add({ name: 'Safe', participants: ['B'], createdAt: 2 });
    const e1 = await db.expenses.add(makeExpense(t1, 'e1'));
    const e2 = await db.expenses.add(makeExpense(t1, 'e2'));
    const e3 = await db.expenses.add(makeExpense(t2, 'e3'));
    await db.receipts.add({ expenseId: e1, full: blob('1'), thumb: blob('1t') });
    await db.receipts.add({ expenseId: e3, full: blob('3'), thumb: blob('3t') });

    await deleteTripDeep(t1);

    expect(await db.trips.get(t1)).toBeUndefined();
    expect(await db.expenses.where('tripId').equals(t1).count()).toBe(0);
    expect(await db.receipts.where('expenseId').anyOf([e1, e2]).count()).toBe(0);
    // The other trip's data is intact:
    expect(await db.trips.get(t2)).toBeDefined();
    expect(await db.expenses.get(e3)).toBeDefined();
    expect(await db.receipts.where('expenseId').equals(e3).count()).toBe(1);
  });

  it('renaming a trip updates only the name and keeps participants/expenses', async () => {
    const id = await db.trips.add({ name: 'Old', participants: ['A', 'B'], createdAt: 1 });
    await db.expenses.add(makeExpense(id, 'kept'));
    await db.trips.update(id, { name: 'New name' });
    const trip = await db.trips.get(id);
    expect(trip.name).toBe('New name');
    expect(trip.participants).toEqual(['A', 'B']);
    expect(await db.expenses.where('tripId').equals(id).count()).toBe(1);
  });
});
