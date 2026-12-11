// Config and encoding footguns. The nodes reject "0x00" and bare JSON numbers for u64/u128
// — getting hex encoding wrong is a worst case that silently breaks every payment.
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.ARAKNET_DB = "/tmp/araknet-config-test-unused.db";
const { config, toHexShannons, SHANNONS_PER_CKB } = await import("../src/config.js");

test("best case: hex encoding matches the node's expectations", () => {
  assert.equal(toHexShannons(499n * SHANNONS_PER_CKB), "0xb9e459300"); // 499 CKB, from the pinned reference
  assert.equal(toHexShannons(1n), "0x1");
  assert.equal(toHexShannons("10000000"), "0x989680"); // decimal-string amounts from the ledger
});

test("worst case: zero is 0x0, never the rejected 0x00", () => {
  assert.equal(toHexShannons(0), "0x0");
});

test("best case: price and commission are sane by default", () => {
  assert.equal(typeof config.priceShannons, "bigint");
  assert.ok(config.priceShannons > 0n);
  assert.ok(config.resellerCommission >= 0 && config.resellerCommission < 1);
  assert.ok(config.pollIntervalMs >= 50, "poll faster than 50ms risks RPC 429 collapse (#1742)");
});

test("worst case: payment timeout is always set — unset timeout is an open upstream gap", () => {
  assert.ok(Number.isInteger(config.paymentTimeoutSecs) && config.paymentTimeoutSecs > 0);
});
