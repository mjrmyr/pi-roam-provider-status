import assert from "node:assert/strict";
import { it } from "node:test";
import { codexUsage, radiusUsage } from "../usage.ts";

it("compares usage with time elapsed in each Codex window", () => {
	const status = codexUsage("Codex", {
		rate_limit: {
			primary_window: { used_percent: 26, limit_window_seconds: 18000, reset_after_seconds: 16200 },
			secondary_window: { used_percent: 6, limit_window_seconds: 604800, reset_after_seconds: 302400 },
		},
	});
	assert.deepEqual(status.windows, [
		{ label: "5h", remaining: 74, pace: "ahead" },
		{ label: "Weekly", remaining: 94, pace: "behind" },
	]);
});

it("keeps the signed-in seat separate from available organization credit", () => {
	const status = radiusUsage(
		"Radius",
		"mine",
		{
			plan_overflow_enabled: false,
			membership: { current_period_start: "2026-07-01T00:00:00Z", current_period_end: "2026-07-31T00:00:00Z" },
			seats: [
				{ principal_id: "other", used: 0, allowance: 100 },
				{ principal_id: "mine", used: 50, allowance: 100 },
			],
		},
		{ currency: "USD", balance: { credit_balance: 5, available: 3 } },
		Date.parse("2026-07-16T00:00:00Z"),
	);
	assert.deepEqual(status, {
		name: "Radius",
		windows: [{ label: "Plan", remaining: 50, pace: "on" }],
		credits: 3,
		overflow: false,
	});
});

it("does not present missing limits as an empty or full plan", () => {
	assert.deepEqual(codexUsage("Codex", undefined).windows, []);
	assert.deepEqual(radiusUsage("Radius", "mine", undefined, { currency: "USD", balance: { available: 0 } }, 0), {
		name: "Radius",
		windows: [],
		credits: 0,
	});
	assert.deepEqual(
		radiusUsage("Radius", "mine", { seats: [{ principal_id: "mine", used: 7, allowance: 5 }] }, undefined, 0),
		{ name: "Radius", windows: [{ label: "Plan", remaining: 0 }] },
	);
});

it("keeps Codex remaining usage when reset timing is missing or out of range", () => {
	const status = codexUsage("Codex", {
		rate_limit: {
			primary_window: { used_percent: 26, limit_window_seconds: 18000 },
			secondary_window: { used_percent: 6, limit_window_seconds: 604800, reset_after_seconds: 604801 },
		},
	});
	assert.deepEqual(status.windows, [
		{ label: "5h", remaining: 74 },
		{ label: "Weekly", remaining: 94 },
	]);
});

it("omits Radius pace once the reported billing period ends", () => {
	const status = radiusUsage(
		"Radius",
		"mine",
		{
			membership: { current_period_start: "2026-07-01T00:00:00Z", current_period_end: "2026-07-31T00:00:00Z" },
			seats: [{ principal_id: "mine", used: 1, allowance: 100 }],
		},
		undefined,
		Date.parse("2026-07-31T00:00:00Z"),
	);
	assert.deepEqual(status.windows, [{ label: "Plan", remaining: 99 }]);
});
