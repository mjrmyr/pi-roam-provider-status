import assert from "node:assert/strict";
import { it } from "node:test";
import { codexUsage, radiusUsage } from "../usage.ts";

it("reports pace and the reset time for each Codex window", () => {
	const status = codexUsage("Codex", {
		rate_limit: {
			primary_window: {
				used_percent: 26,
				limit_window_seconds: 18000,
				reset_after_seconds: 16200,
				reset_at: 1784151000,
			},
			secondary_window: {
				used_percent: 6,
				limit_window_seconds: 604800,
				reset_after_seconds: 302400,
				reset_at: 1784437200,
			},
		},
	});
	assert.deepEqual(status.windows, [
		{ label: "5h", remaining: 74, pace: "ahead", resetAtMs: 1784151000000 },
		{ label: "Weekly", remaining: 94, pace: "behind", resetAtMs: 1784437200000 },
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
		windows: [{ label: "Plan", remaining: 50, pace: "on", resetAtMs: Date.parse("2026-07-31T00:00:00Z") }],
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
			secondary_window: { used_percent: 6, limit_window_seconds: 604800, reset_after_seconds: 604801, reset_at: 0 },
		},
	});
	assert.deepEqual(status.windows, [
		{ label: "5h", remaining: 74 },
		{ label: "Weekly", remaining: 94 },
	]);
});

it("omits Radius pace and reset time once the reported billing period ends", () => {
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
