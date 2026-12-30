import type { Usage } from "./own.ts";

function record(value: unknown): Record<string, unknown> {
	return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function getUsageWindow(label: string, used: number, elapsedFraction: number | undefined): Usage["windows"][number] {
	const remaining = Math.max(0, Math.min(100, 100 - used));
	if (elapsedFraction === undefined || !(elapsedFraction >= 0 && elapsedFraction < 1)) return { label, remaining };
	const paceDifference = used - 100 * elapsedFraction;
	return { label, remaining, pace: paceDifference >= 1 ? "ahead" : paceDifference <= -1 ? "behind" : "on" };
}

export function codexUsage(name: string, response: unknown): Usage {
	const limits = record(record(response).rate_limit);
	const windows = [];
	for (const value of [limits.primary_window, limits.secondary_window]) {
		const { used_percent, limit_window_seconds, reset_after_seconds } = record(value);
		if (typeof used_percent !== "number" || typeof limit_window_seconds !== "number" || limit_window_seconds <= 0)
			continue;
		const hours = limit_window_seconds / 3600;
		const label = hours === 168 ? "Weekly" : hours >= 24 ? `${hours / 24}d` : `${hours}h`;
		const elapsedFraction =
			typeof reset_after_seconds === "number" ? 1 - reset_after_seconds / limit_window_seconds : undefined;
		windows.push(getUsageWindow(label, used_percent, elapsedFraction));
	}
	return { name, windows };
}

export function radiusUsage(
	name: string,
	principal: string,
	membership: unknown,
	balance: unknown,
	nowMs: number,
): Usage {
	const { seats, plan_overflow_enabled, membership: period } = record(membership);
	const { used, allowance } = record(
		Array.isArray(seats) ? seats.find((item) => record(item).principal_id === principal) : undefined,
	);
	const { current_period_start, current_period_end } = record(period);
	const periodStart = typeof current_period_start === "string" ? Date.parse(current_period_start) : NaN;
	const periodEnd = typeof current_period_end === "string" ? Date.parse(current_period_end) : NaN;
	const elapsedFraction = periodStart < periodEnd ? (nowMs - periodStart) / (periodEnd - periodStart) : undefined;
	const { available } = record(record(balance).balance);
	const windows =
		typeof used === "number" && typeof allowance === "number" && allowance > 0
			? [getUsageWindow("Plan", (100 * used) / allowance, elapsedFraction)]
			: [];
	return {
		name,
		windows,
		...(typeof available === "number" && record(balance).currency === "USD" ? { credits: available } : {}),
		...(typeof plan_overflow_enabled === "boolean" ? { overflow: plan_overflow_enabled } : {}),
	};
}
