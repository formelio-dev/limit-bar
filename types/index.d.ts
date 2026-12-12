export type Limit = { percent: number; resetsAt?: string }

declare module 'claude-code' {
  interface PluginState {
    'limit-bar': { limit: Limit | null; week: Limit | null; context: number | null }
  }
}
