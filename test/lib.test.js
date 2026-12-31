import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyDoc, mergeDocs, parseDoc, putExpenses, ranges, removeExpenses, replaceAll, sumOf, parseISO, cleanAmount } from '../src/lib.js';

const e = (id, amount = 10, timestampISO = '2026-12-31T09:00:00.000') => ({ id, item: id, amount, timestampISO });

test('two devices adding separately keeps both', () => {
  const a = putExpenses(emptyDoc(), [e('a')]);
  const b = putExpenses(emptyDoc(), [e('b')]);
  assert.equal(mergeDocs(a, b).expenses.length, 2);
});

test('a delete is not undone by a stale device, but Undo works', () => {
  const stale = putExpenses(emptyDoc(), [e('a')]);
  const gone = removeExpenses(stale, ['a']);
  assert.equal(mergeDocs(stale, gone).expenses.length, 0);
  assert.equal(mergeDocs(gone, stale).expenses.length, 0);
  const undone = putExpenses(gone, [e('a')]);
  assert.equal(mergeDocs(undone, gone).expenses.length, 1);
});

test('newest edit wins in either order', () => {
  const v1 = putExpenses(emptyDoc(), [e('a', 10)]);
  const v2 = putExpenses(v1, [e('a', 25)]);
  assert.equal(mergeDocs(v1, v2).expenses[0].amount, 25);
  assert.equal(mergeDocs(v2, v1).expenses[0].amount, 25);
});

test('replace removes the old rows for every device', () => {
  const old = putExpenses(emptyDoc(), [e('a'), e('b')]);
  const next = replaceAll(old, [e('b'), e('c')]);
  assert.deepEqual(mergeDocs(old, next).expenses.map((x) => x.id).sort(), ['b', 'c']);
});

test('reads a Flutter export and rejects junk', () => {
  const doc = parseDoc(JSON.stringify({ app: 'Khoroch', version: 1, expenses: [e('1', 12.5, '2026-10-01T08:30:00.123456')] }));
  assert.equal(parseISO(doc.expenses[0].timestampISO).getHours(), 8);
  assert.throws(() => parseDoc('{"a":1}'));
  assert.throws(() => parseDoc(JSON.stringify({ expenses: [e('1', -5)] })));
});

test('date ranges', () => {
  const list = [e('today', 1, '2026-12-31T00:00:00'), e('yday', 2, '2026-12-30T23:59:59'), e('nov', 4, '2026-11-15T12:00:00')];
  const r = ranges(list, new Date(2026, 11, 31, 10));
  assert.deepEqual([sumOf(r.today), sumOf(r.yesterday), sumOf(r.month), sumOf(r.lastMonth)], [1, 2, 3, 4]);
});

test('amount input allows two decimals at most', () => {
  assert.ok(cleanAmount('12.50'));
  assert.ok(!cleanAmount('1.234'));
  assert.ok(!cleanAmount('1e3'));
});
