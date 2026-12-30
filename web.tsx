import { defineFacet, num, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { createPortal, plugin, useAction, useHeld, useMe, usePageSlot } from "@earendil-works/pi-roam/v1/web";
import { CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";
import { type PointerEvent, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { ProviderStatus, type Usage } from "./own.ts";
import { statusPlugin } from "./plugin.ts";
import styles from "./status.module.css";

export default defineFacet((_host, self) => {
	self.contribute(CodingRailSections, [
		{ slot: "body", part: statusPlugin.id("limits"), order: 60, component: StatusSection },
	]);
});

const heightSlot = plugin("mjrmyr.provider-status").pageSlot<number>("height", {
	initial: 252,
	stored: { version: 1, schema: num({ min: 0 }) },
});

function StatusSection({ root }: { root: WorkspaceId }) {
	const me = useMe();
	return me?.kind === "person" && me.owner ? <Limits key={root} root={root} /> : null;
}

function Limits({ root }: { root: WorkspaceId }) {
	const hold = useHeld(ProviderStatus, { workspace: root }, [] as const);
	const source = hold.kind === "ready" ? hold.held.plain : undefined;
	const action = useAction(hold.kind === "ready" ? hold.held : undefined);
	const [rows, setRows] = useState<Usage[]>();
	const [checked, setChecked] = useState<Date>();
	const marker = useRef<HTMLSpanElement>(null);
	const [dock, setDock] = useState<HTMLElement | null>(null);
	const [height, saveHeight] = usePageSlot(heightSlot);
	const [dragHeight, setDragHeight] = useState<number>();
	useLayoutEffect(() => {
		setDock(marker.current?.closest<HTMLElement>("[data-coding-sidebar] > :has([data-coding-rail-scroll])") ?? null);
	}, []);
	const [failed, setFailed] = useState(false);
	const read = useEffectEvent((from: NonNullable<typeof source>) => action.overlap((ctx) => from.read(ctx)));
	useEffect(() => {
		if (!source) return;
		let closed = false;
		let timer: number;
		let checking = false;
		async function refresh() {
			if (checking || closed) return;
			window.clearTimeout(timer);
			if (!document.hidden && source) {
				checking = true;
				const result = await read(source);
				checking = false;
				if (closed) return;
				setFailed(result.kind !== "done");
				if (result.kind === "done") {
					setRows(result.value);
					setChecked(new Date());
				}
			}
			timer = window.setTimeout(refresh, 60000);
		}
		void refresh();
		document.addEventListener("visibilitychange", refresh);
		window.addEventListener("focus", refresh);
		return () => {
			closed = true;
			document.removeEventListener("visibilitychange", refresh);
			window.removeEventListener("focus", refresh);
			window.clearTimeout(timer);
		};
	}, [source]);
	function resize(event: PointerEvent<HTMLButtonElement>) {
		if (!dock || event.button !== 0) return;
		const panel = event.currentTarget.parentElement!;
		event.preventDefault();
		const grip = event.currentTarget;
		grip.setPointerCapture(event.pointerId);
		const start = event.clientY;
		const initialHeight = panel.clientHeight;
		function move(pointer: globalThis.PointerEvent) {
			setDragHeight(Math.max(0, initialHeight + start - pointer.clientY));
		}
		function finish() {
			grip.removeEventListener("pointermove", move);
			saveHeight(panel.clientHeight);
			setDragHeight(undefined);
		}
		grip.addEventListener("pointermove", move);
		grip.addEventListener("lostpointercapture", finish, { once: true });
	}
	const panel =
		hold.kind === "unavailable" || rows?.length === 0 ? null : (
			<section
				className={styles.panel}
				data-provider-status=""
				style={dock ? { height: dragHeight ?? height } : undefined}
			>
				{dock && (
					<button
						className={styles.grip}
						type="button"
						aria-label="Resize usage panel"
						title="Drag or use ↑ and ↓ to resize"
						onPointerDown={resize}
						onKeyDown={(event) => {
							if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
							event.preventDefault();
							const change = event.key === "ArrowUp" ? 16 : -16;
							saveHeight(Math.max(0, event.currentTarget.parentElement!.clientHeight + change));
						}}
					/>
				)}
				<div className={styles.content}>
					<div className={styles.heading}>
						<strong>Usage remaining</strong>
						<span>
							{failed || hold.kind === "failed"
								? "Update failed"
								: checked
									? `Checked ${checked.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
									: "Checking…"}
						</span>
					</div>
					{rows?.map((row) => (
						<Provider key={row.name} row={row} />
					))}
				</div>
			</section>
		);
	return (
		<>
			<span hidden ref={marker} />
			{dock ? createPortal(panel, dock) : panel}
		</>
	);
}

const paceLabels = {
	ahead: { label: "Ahead", description: "Using allowance faster than an even pace" },
	on: { label: "On pace", description: "Using allowance at about an even pace" },
	behind: { label: "Behind", description: "Using allowance slower than an even pace" },
};

const resetTimeFormat = new Intl.DateTimeFormat(undefined, {
	month: "short",
	day: "numeric",
	hour: "numeric",
	minute: "2-digit",
});

function Provider({ row }: { row: Usage }) {
	return (
		<div className={styles.provider}>
			<strong>{row.name}</strong>
			{row.windows.map(({ label, remaining, pace, resetAtMs }) => (
				<div key={label} className={styles.window}>
					<span>{label}</span>
					<div className={styles.track}>
						<div style={{ width: `${remaining}%`, backgroundColor: remaining < 10 ? "#df8957" : "#4ba88d" }} />
					</div>
					<span className={styles.windowStatus}>
						{remaining > 0 && remaining < 1 ? "<1" : Math.round(remaining)}%
						{pace && (
							<span data-pace={pace} title={paceLabels[pace].description}>
								{" · "}
								{paceLabels[pace].label}
							</span>
						)}
					</span>
					{resetAtMs !== undefined && (
						<time className={styles.resetTime} dateTime={new Date(resetAtMs).toISOString()}>
							Resets {resetTimeFormat.format(resetAtMs)}
						</time>
					)}
				</div>
			))}
			{row.credits !== undefined ? (
				<div className={styles.credits}>
					<span>Extra credits{row.overflow === false ? " (off)" : ""}</span>
					<span>${row.credits.toFixed(2)}</span>
				</div>
			) : null}
			{row.windows.length === 0 && row.credits === undefined ? <span>{row.notice ?? "Unavailable"}</span> : null}
		</div>
	);
}
