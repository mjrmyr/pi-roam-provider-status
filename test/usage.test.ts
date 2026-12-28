import assert from "node:assert/strict";
import { it } from "node:test";
import { codexUsage, radiusUsage } from "../usage.ts";

it("shows remaining, not spent, in both Codex windows", () => {
	const status = codexUsage("Codex", {
		rate_limit: {
			primary_window: { used_percent: 26, limit_window_seconds: 18000 },
			secondary_window: { used_percent: 6, limit_window_seconds: 604800 },
		},
	});
	assert.deepEqual(status.windows, [
		{ label: "5h", remaining: 74 },
		{ label: "Weekly", remaining: 94 },
	]);
});

it("keeps the signed-in seat separate from available organization credit", () => {
	const status = radiusUsage(
		"Radius",
		"mine",
		{
			plan_overflow_enabled: false,
			seats: [
				{ principal_id: "other", used: 0, allowance: 100 },
				{ principal_id: "mine", used: 99.75, allowance: 100 },
			],
		},
		{ currency: "USD", balance: { credit_balance: 5, available: 3 } },
	);
	assert.deepEqual(status, {
		name: "Radius",
		windows: [{ label: "Plan", remaining: 0.25 }],
		credits: 3,
		overflow: false,
	});
});

it("does not present missing limits as an empty or full plan", () => {
	assert.deepEqual(codexUsage("Codex", undefined).windows, []);
	assert.deepEqual(radiusUsage("Radius", "mine", undefined, { currency: "USD", balance: { available: 0 } }), {
		name: "Radius",
		windows: [],
		credits: 0,
	});
	assert.deepEqual(
		radiusUsage("Radius", "mine", { seats: [{ principal_id: "mine", used: 7, allowance: 5 }] }, undefined),
		{ name: "Radius", windows: [{ label: "Plan", remaining: 0 }] },
	);
});
