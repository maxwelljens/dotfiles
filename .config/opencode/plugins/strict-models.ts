// strict-models — turns OpenCode's silent model fallback into a hard error.
//
// By default, when an agent's configured `model` cannot be resolved, a subagent
// silently inherits the parent session's model. This plugin intercepts model
// resolution and fails the request loudly when the agent's configured model is
// not available in the current location's catalog.
//
// Zero-dependency V2 plugin: OpenCode reads the default export's `id` + `setup()`.
// Agents with no configured model are left alone (inheritance stays intentional).
// Auxiliary requests (title, compaction, generate) are not policed.
//
// Note: the `experimental.model.resolve` hook is experimental upstream; if a
// future OpenCode release renames it, re-check the server plugins docs.

type ModelRef = { providerID?: string; id?: string; variant?: string }

export default {
  id: "strict-models",
  async setup(ctx: any) {
    await ctx.session.hook("experimental.model.resolve", async (event: any) => {
      // Only police the agent loop, not maintenance/title/generate requests.
      if (event.kind !== "primary") return

      const resp = await ctx.agent.get({ agentID: event.agent }).catch(() => undefined)
      const agent = resp?.data ?? resp
      const ref: ModelRef | undefined = agent?.model
      // No configured model -> inheriting the session model is intentional.
      if (!ref?.providerID || !ref?.id) return

      const modelsResp: any = await ctx.model.list()
      const models: any[] = Array.isArray(modelsResp) ? modelsResp : (modelsResp?.data ?? [])
      const available = models.some(
        (m) => m.providerID === ref.providerID && m.id === ref.id && m.enabled !== false,
      )
      if (!available) {
        const configured = `${ref.providerID}/${ref.id}${ref.variant ? "#" + ref.variant : ""}`
        const resolved = `${event.model.providerID}/${event.model.id}`
        throw new Error(
          `strict-models: agent "${event.agent}" is configured for "${configured}", ` +
            `which is not available in this project. Refusing silent fallback to "${resolved}". ` +
            `Fix the agent's "model" field (provider/model) or connect its provider.`,
        )
      }
    })
  },
}