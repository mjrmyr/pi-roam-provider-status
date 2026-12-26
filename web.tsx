import { defineFacet, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useAction, useHeld, useMe } from "@earendil-works/pi-roam/v1/web";
import { CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";
import { useEffect, useEffectEvent, useState } from "react";
import { ProviderStatus, type Usage } from "./own.ts";
import { statusPlugin } from "./plugin.ts";
import styles from "./status.module.css";

export default defineFacet((_host, self) => {
	self.contribute(CodingRailSections, [
		{ slot: "body", part: statusPlugin.id("limits"), order: 60, component: StatusSection },
	]);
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
	const [failed, setFailed] = useState(false);
	const read = useEffectEvent((from: NonNullable<typeof source>) => action.overlap((ctx) => from.read(ctx)));
	useEffect(() => {
		if (!source) return;
		let closed = false;
		let timer: number;
		async function refresh() {
			if (!document.hidden && source) {
				const result = await read(source);
				if (closed) return;
				setFailed(result.kind !== "done");
				if (result.kind === "done") setRows(result.value);
			}
			timer = window.setTimeout(refresh, 60000);
		}
		void refresh();
		return () => {
			closed = true;
			window.clearTimeout(timer);
		};
	}, [source]);
	if (hold.kind === "unavailable" || rows?.length === 0) return null;
	return (
		<details className={styles.panel} open data-provider-status="">
			<summary>Usage remaining</summary>
			{failed || hold.kind === "failed" ? <span>Update unavailable</span> : !rows ? <span>Checking…</span> : null}
			{rows?.map((row) => (
				<Provider key={row.name} row={row} />
			))}
		</details>
	);
}

function Provider({ row }: { row: Usage }) {
	return (
		<div className={styles.provider}>
			<strong>{row.name}</strong>
			{row.windows.map(({ label, remaining }) => (
				<div key={label} className={styles.window}>
					<span>{label}</span>
					<div className={styles.track}>
						<div style={{ width: `${remaining}%`, backgroundColor: remaining < 10 ? "#df8957" : "#4ba88d" }} />
					</div>
					<span>{remaining > 0 && remaining < 1 ? "<1" : Math.round(remaining)}%</span>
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
