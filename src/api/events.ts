import type { LonelogApiEventMap, LonelogApiEventRef } from "./types";

export class LonelogApiEvents {
	private nextId = 1;
	private listeners = new Map<keyof LonelogApiEventMap, Map<number, (payload: unknown) => unknown>>();

	on<K extends keyof LonelogApiEventMap>(
		name: K,
		callback: (payload: LonelogApiEventMap[K]) => unknown
	): LonelogApiEventRef {
		const id = this.nextId++;
		const listeners = this.listeners.get(name) ?? new Map<number, (payload: unknown) => unknown>();
		listeners.set(id, callback);
		this.listeners.set(name, listeners);
		return { name, id };
	}

	off<K extends keyof LonelogApiEventMap>(
		name: K,
		callback: (payload: LonelogApiEventMap[K]) => unknown
	): void {
		const listeners = this.listeners.get(name);
		if (!listeners) return;

		for (const [id, registered] of listeners.entries()) {
			if (registered === (callback)) {
				listeners.delete(id);
			}
		}
	}

	offref(ref: LonelogApiEventRef): void {
		this.listeners.get(ref.name)?.delete(ref.id);
	}

	trigger<K extends keyof LonelogApiEventMap>(name: K, payload: LonelogApiEventMap[K]): void {
		const listeners = this.listeners.get(name);
		if (!listeners) return;

		for (const callback of listeners.values()) {
			callback(payload);
		}
	}
}
