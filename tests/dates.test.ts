import test from "node:test";
import assert from "node:assert/strict";
import { formatDateTime, formatDate } from "../src/lib/dates";
test("dates always show in Sri Lanka time, regardless of server timezone", () => {
 assert.equal(formatDateTime("2026-10-13T02:18:34.019Z"), "13 Oct 2026, 07:48");
 // 8pm UTC is already the next day in Sri Lanka
 assert.equal(formatDate("2026-10-12T20:00:00Z"), "13 Oct 2026");
});
