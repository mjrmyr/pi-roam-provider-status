import {
	arr,
	bool,
	method,
	num,
	obj,
	oneOf,
	opt,
	Server,
	type Static,
	str,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { statusPlugin } from "./plugin.ts";

const Usage = obj({
	name: str(),
	windows: arr(
		obj({ label: str(), remaining: num(), pace: opt(oneOf("ahead", "on", "behind")), resetAtMs: opt(num()) }),
	),
	credits: opt(num()),
	overflow: opt(bool()),
	notice: opt(str()),
});
export type Usage = Static<typeof Usage>;
export const ProviderStatus = statusPlugin.remote("status", {
	version: 1,
	params: { workspace: WorkspaceId },
	hostAddress: () => Server(),
	admission: obj({}),
	methods: { read: method(undefined, arr(Usage)) },
});
