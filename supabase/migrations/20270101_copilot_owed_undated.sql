-- 20270101_copilot_owed_undated.sql
-- A debt with no date: money borrowed from a friend, to pay back when you can.
--
-- copilot_obligations asked for the day it is due, which suits an invoice and
-- made the most ordinary debt there is impossible to write down. With this, a
-- debt may have none. It is listed and in the totals on the Money tab, and in
-- no forecast: there is no day to count it on, and the screen says so.
--
-- Payments on a debt need nothing here: each is a row in copilot_transactions
-- whose fingerprint names the debt (src/lib/copilot/money/owed.ts).
--
-- Changes no row and removes nothing. Safe to run twice. Until this is applied
-- the Money tab refuses a debt with no date and names this file.

alter table copilot_obligations alter column due_on drop not null;
