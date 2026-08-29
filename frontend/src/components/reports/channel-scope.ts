/** Hisobot kanali: umumiy | sex | joyida */
export type ChannelScope = "all" | "workshop" | "on_site";

/** API `fulfillmentMode` ga moslash. */
export function channelScopeToFulfillmentMode(
  scope: ChannelScope,
): "" | "workshop" | "on_site" {
  return scope === "all" ? "" : scope;
}
