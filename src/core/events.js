// tiny event bus that connects the simulation, the scene and the interface
const handlers = new Map();

export function on(event, fn) {
    if (!handlers.has(event)) handlers.set(event, new Set());
    handlers.get(event).add(fn);
    return () => handlers.get(event).delete(fn);
}

export const emit = (event, data) => handlers.get(event)?.forEach(fn => fn(data));
