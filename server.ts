import { type Context, defineFacet, until } from "@earendil-works/pi-roam/v1";
import { ModelProvider, SessionModels } from "@earendil-works/pi-roam/v1/providers";
import { admitOwner, ServerRuntime, Things, thingAs } from "@earendil-works/pi-roam/v1/server";
import { RadiusAccess, type RadiusAccessValue } from "@earendil-works/pi-roam/v1/server/radius";
import { ProviderStatus, type Usage } from "./own.ts";
import { codexUsage, radiusUsage } from "./usage.ts";

async function readUsage(url: string, token: string, headers: Record<string, string> = {}): Promise<unknown> {
	const response = await fetch(url, {
		headers: { ...headers, Authorization: `Bearer ${token}` },
		redirect: "error",
		signal: AbortSignal.timeout(10000),
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return response.json();
}

export default defineFacet((host) => {
	host.serve(
		ProviderStatus,
		({ workspace }, _principal, _admitted, self) => {
			const radius = self.registry(RadiusAccess);
			const runtime = self.registry(ServerRuntime);
			const providerOf = thingAs(self, ModelProvider);
			return {
				read: async (context) =>
					runtime.value.host.root(async (ctx) => {
						const models = await ctx.get(SessionModels, { workspace, agents: "new" });
						await until(models.complete, (complete) => complete, ctx);
						if (!models.list) throw new Error("Providers unavailable");
						const rows = await models.list({}, ctx);
						const things = await ctx.get(Things, {});
						return Promise.all(
							rows.map(async ({ provider, name }): Promise<Usage> => {
								try {
									const kind = await things.kindOf({ thing: provider }, ctx);
									if (kind === "pi.radius.models") return await readRadius(name, radius.value, ctx);
									if (kind !== "pi.providers.openai-codex")
										return { name, windows: [], notice: "Limits not reported" };
									const account = await providerOf({ workspace, thing: provider }, ctx);
									const info = await until(account.info, () => true, ctx);
									if (info.status !== "signedIn") return { name, windows: [], notice: "Sign in again" };
									if (info.method !== "oauth" || !account.authorize)
										return { name, windows: [], notice: "Limits not reported" };
									const { auth } = await account.authorize({}, ctx);
									return await readCodex(name, auth.apiKey);
								} catch {
									return { name, windows: [], notice: "Unavailable" };
								}
							}),
						);
					}, context),
			};
		},
		{ admit: admitOwner },
	);
});

async function readRadius(name: string, access: RadiusAccessValue | undefined, ctx: Context): Promise<Usage> {
	if (!access) return { name, windows: [], notice: "Sign in again" };
	const token = await access.token(ctx);
	const billing = `${access.gateway}/v1/organizations/${encodeURIComponent(access.organization)}/billing`;
	const [membership, balance] = await Promise.all(
		["membership", "balance"].map((endpoint) => readUsage(`${billing}/${endpoint}`, token).catch(() => undefined)),
	);
	return radiusUsage(name, access.principal, membership, balance, Date.now());
}

async function readCodex(name: string, token: string | undefined): Promise<Usage> {
	if (!token) return { name, windows: [] };
	const payload = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString());
	const id = payload["https://api.openai.com/auth"]?.chatgpt_account_id;
	if (typeof id !== "string") return { name, windows: [] };
	const response = await readUsage("https://chatgpt.com/backend-api/wham/usage", token, { "ChatGPT-Account-Id": id });
	return codexUsage(name, response);
}
