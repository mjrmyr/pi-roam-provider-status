# Provider status

The left sidebar shows remaining subscription allowances and available Radius credits to Pi owners.

The panel checks providers available to new chats at the sidebar root once a minute while the page is visible. Codex reports its subscription windows. Radius shows the signed-in seat's plan and the organization's available USD credit after reservations. “Off” means the organization has disabled spending beyond the plan. Other providers show “Limits not reported”.

## Install

Add this checkout in Pi Roam under **Plugins → Add plugin**, then enable it. You don't need `npm ci` to use the plugin.

## Development

Use Node 26.15.1 or later.

```sh
npm ci
npm run check
npm test
```
