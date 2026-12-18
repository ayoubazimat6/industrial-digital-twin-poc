// Shared UI state (minimal Zustand-like store):
// the selected tag is the single asset identifier that synchronizes 3D, schematic, graph, trends and equations.
const listeners = new Set();
export const store = {
  state: { sel: 'WIQ-101', section: 'engineering' },
  set(patch) {
    const prev = this.state;
    this.state = { ...prev, ...patch };
    for (const fn of listeners) fn(this.state, prev);
  },
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
};
export const select = tag => store.set({ sel: tag });
