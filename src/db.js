import Dexie from 'dexie';

// IndexedDB via Dexie. Receipts (image blobs) live in their own table so the
// expense list stays light; localStorage is never used for images.
export const db = new Dexie('trip-splitter');

db.version(1).stores({
  trips: '++id, name, createdAt',
  expenses: '++id, tripId, date',
  receipts: '++id, expenseId',
});

export async function deleteExpenseDeep(expenseId) {
  await db.transaction('rw', db.expenses, db.receipts, async () => {
    await db.receipts.where('expenseId').equals(expenseId).delete();
    await db.expenses.delete(expenseId);
  });
}

export async function deleteTripDeep(tripId) {
  await db.transaction('rw', db.trips, db.expenses, db.receipts, async () => {
    const expenseIds = await db.expenses
      .where('tripId')
      .equals(tripId)
      .primaryKeys();
    await db.receipts.where('expenseId').anyOf(expenseIds).delete();
    await db.expenses.where('tripId').equals(tripId).delete();
    await db.trips.delete(tripId);
  });
}
