import type { Usage } from "./own.ts";

function record(value: unknown): Record<string, unknown> {
	return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function remaining(used: number) {
	return Math.max(0, Math.min(100, 100 - used));
}

export function codexUsage(name: string, response: unknown): Usage {
	const limits = record(record(response).rate_limit);
	const windows = [];
	for (const value of [limits.primary_window, limits.secondary_window]) {
		const { used_percent, limit_window_seconds } = record(value);
		if (typeof used_percent !== "number" || typeof limit_window_seconds !== "number" || limit_window_seconds <= 0)
			continue;
		const hours = limit_window_seconds / 3600;
		const label = hours === 168 ? "Weekly" : hours >= 24 ? `${hours / 24}d` : `${hours}h`;
		windows.push({ label, remaining: remaining(used_percent) });
	}
	return { name, windows };
}

export function radiusUsage(name: string, principal: string, membership: unknown, balance: unknown): Usage {
	const { seats, plan_overflow_enabled } = record(membership);
	const { used, allowance } = record(
		Array.isArray(seats) ? seats.find((item) => record(item).principal_id === principal) : undefined,
	);
	const { available } = record(record(balance).balance);
	const windows =
		typeof used === "number" && typeof allowance === "number" && allowance > 0
			? [{ label: "Plan", remaining: remaining((100 * used) / allowance) }]
			: [];
	return {
		name,
		windows,
		...(typeof available === "number" && record(balance).currency === "USD" ? { credits: available } : {}),
		...(typeof plan_overflow_enabled === "boolean" ? { overflow: plan_overflow_enabled } : {}),
	};
}
