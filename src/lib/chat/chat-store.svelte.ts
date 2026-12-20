import {
	CHAT_BUFFER_MAX,
	CHAT_FLOOD_MAX,
	CHAT_FLOOD_WINDOW_MS,
	CHAT_MAX_LEN,
	MAX_PARTICIPANTS_DEFAULT,
	PROTOCOL_VERSION
} from '../protocol/constants';
import { parseChatEvent, parseChatMediaEvent } from '../protocol/parse';
import type { ChatEvent, ChatImageEvent, ChatMediaEvent } from '../protocol/schemas';

export type ChatErrorCode =
	'empty' | 'too_long' | 'rate_limited' | 'send_failed' | 'invalid_image' | 'image_too_large';

export type ChatSendResult<T extends ChatEvent | ChatMediaEvent = ChatEvent | ChatMediaEvent> =
	{ ok: true; event: T } | { ok: false; code: ChatErrorCode };

/**
 * The only events the room shows as system notices (owner decision, U1.3). They are
 * derived from presence and host changes, so they must never travel as chat events.
 */
export type ChatSystemKind = 'joined' | 'left' | 'host_changed';

/** A local-only notice; deliberately not a `ChatEvent` and never sent over the wire. */
export interface ChatSystemEntry {
	kind: 'system';
	id: string;
	ts: number;
	event: ChatSystemKind;
	nickname: string;
}

export type ChatTextEntry = ChatEvent & { kind: 'message'; messageKind: 'text' };
export type ChatEmojiEntry = {
	kind: 'message';
	messageKind: 'emoji';
	v: typeof PROTOCOL_VERSION;
	id: string;
	nickname: string;
	ts: number;
	emoji: string;
	text?: string;
};
export type ChatImageEntry = {
	kind: 'message';
	messageKind: 'image';
	v: typeof PROTOCOL_VERSION;
	id: string;
	nickname: string;
	ts: number;
	text: string;
	image: ChatImageEvent['image'];
};

export type ChatMessageEntry = ChatTextEntry | ChatEmojiEntry | ChatImageEntry;

export type ChatEntry = ChatMessageEntry | ChatSystemEntry;

export interface ChatStoreOptions {
	nickname: string;
	send: (event: ChatEvent) => Promise<void>;
	sendMedia?: (event: ChatMediaEvent) => Promise<void>;
	/** Injection seam for deterministic tests; the sender clock is display/rate-window only. */
	now?: () => number;
	createId?: () => string;
}

const CHAT_STORAGE_PREFIX = 'watchin:chat:';

interface StoredChat {
	entries: ChatMessageEntry[];
	ownIds: string[];
}

function getStorage(): Storage | null {
	try {
		return typeof localStorage === 'undefined' ? null : localStorage;
	} catch {
		return null;
	}
}

function readStoredChat(key: string): StoredChat | null {
	try {
		const raw = getStorage()?.getItem(key);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as unknown;
		if (typeof parsed !== 'object' || parsed === null) return null;
		const obj = parsed as Record<string, unknown>;
		const ownIds = Array.isArray(obj.ownIds)
			? obj.ownIds
					.filter((value): value is string => typeof value === 'string')
					.slice(-CHAT_BUFFER_MAX)
			: [];
		const rawEntries = Array.isArray(obj.entries) ? obj.entries : [];
		const entries: ChatMessageEntry[] = [];
		for (const item of rawEntries) {
			if (typeof item !== 'object' || item === null || Array.isArray(item)) continue;
			const rawItem = item as Record<string, unknown>;
			const messageKind = rawItem.messageKind;
			if (messageKind === 'emoji') {
				const result = parseChatMediaEvent({
					v: rawItem.v,
					id: rawItem.id,
					nickname: rawItem.nickname,
					ts: rawItem.ts,
					kind: 'emoji',
					emoji: rawItem.emoji,
					...(typeof rawItem.text === 'string' ? { text: rawItem.text } : {})
				});
				if (result.ok && result.value.kind === 'emoji') {
					entries.push({
						kind: 'message',
						messageKind: 'emoji',
						v: result.value.v,
						id: result.value.id,
						nickname: result.value.nickname,
						ts: result.value.ts,
						emoji: result.value.emoji,
						...(result.value.text ? { text: result.value.text } : {})
					});
				}
				continue;
			}
			// Inline image data is intentionally not persisted to localStorage.
			if (messageKind === 'image') continue;
			// Rebuild the strict ChatEvent shape (stored entries may carry an extra `kind` field).
			const result = parseChatEvent({
				v: rawItem.v,
				id: rawItem.id,
				nickname: rawItem.nickname,
				text: rawItem.text,
				ts: rawItem.ts
			});
			if (result.ok) entries.push({ ...result.value, kind: 'message', messageKind: 'text' });
		}
		return { entries: entries.slice(-CHAT_BUFFER_MAX), ownIds };
	} catch {
		return null;
	}
}

/**
 * Room chat (docs/02-protocol.md §4): messages are broadcast-only on the wire (no server
 * replay), but the local buffer is persisted per room so re-entering the room keeps history.
 * Sender identity is not authenticated on the wire - an accepted MVP risk documented in
 * docs/03-data-and-security.md §7 - so the UI renders nickname and text as plain text.
 */
export class ChatStore {
	/** Messages and local system notices in arrival order; the panel renders both. */
	entries = $state<ChatEntry[]>([]);

	readonly #nickname: string;
	readonly #send: (event: ChatEvent) => Promise<void>;
	readonly #sendMedia: (event: ChatMediaEvent) => Promise<void>;
	readonly #now: () => number;
	readonly #createId: () => string;
	/** Ids of messages this client sent: nicknames are not unique, ids are. */
	#ownIds = $state.raw<string[]>([]);
	/**
	 * Accepted messages inside the flood window, regardless of sender. Nicknames come from
	 * the unauthenticated payload, so a per-nickname bucket would let anyone mute a chosen
	 * participant; a flat array also keeps untrusted nicknames out of object keys.
	 */
	#receivedAt: number[] = [];
	#storageKey: string | null = null;

	constructor(options: ChatStoreOptions) {
		this.#nickname = options.nickname;
		this.#send = options.send;
		this.#sendMedia =
			options.sendMedia ?? (() => Promise.reject(new Error('chat_media_unavailable')));
		this.#now = options.now ?? (() => Date.now());
		this.#createId = options.createId ?? (() => crypto.randomUUID());
	}

	get nickname(): string {
		return this.#nickname;
	}

	/** Wire messages only; system notices are visible through `entries`. */
	get messages(): ChatMessageEntry[] {
		return this.entries.filter((entry): entry is ChatMessageEntry => entry.kind === 'message');
	}

	get canSend(): boolean {
		return true;
	}

	/** Own message by id, not by nickname: both participants may pick the same name. */
	isOwn(entry: { id: string }): boolean {
		return this.#ownIds.includes(entry.id);
	}

	#reserveSendSlot(): { ok: true; now: number } | { ok: false; code: ChatErrorCode } {
		return { ok: true, now: this.#now() };
	}

	#releaseSendSlot(): void {}

	#acceptOwn(id: string): void {
		// Only the visible window can be rendered, so ids beyond the buffer are dead weight.
		this.#ownIds = [...this.#ownIds, id].slice(-CHAT_BUFFER_MAX);
	}

	async send(text: string): Promise<ChatSendResult<ChatEvent>> {
		const trimmed = text.trim();
		if (!trimmed) return { ok: false, code: 'empty' };
		if (trimmed.length > CHAT_MAX_LEN) return { ok: false, code: 'too_long' };
		const slot = this.#reserveSendSlot();
		if (!slot.ok) return slot;

		const parsed = parseChatEvent({
			v: PROTOCOL_VERSION,
			id: this.#createId(),
			nickname: this.#nickname,
			text: trimmed,
			ts: slot.now
		});
		if (!parsed.ok) {
			this.#releaseSendSlot();
			return { ok: false, code: 'too_long' };
		}

		// Reserve the slot before awaiting transport so parallel sends cannot bypass the limit.
		// A failed send rolls the reservation back.
		try {
			await this.#send(parsed.value);
		} catch {
			this.#releaseSendSlot();
			return { ok: false, code: 'send_failed' };
		}
		this.#acceptOwn(parsed.value.id);
		// Broadcast has `self: false`, so the sender shows its own message locally.
		this.#append({ ...parsed.value, kind: 'message', messageKind: 'text' });
		return { ok: true, event: parsed.value };
	}

	async sendEmoji(emoji: string): Promise<ChatSendResult<ChatMediaEvent>> {
		const slot = this.#reserveSendSlot();
		if (!slot.ok) return slot;
		const parsed = parseChatMediaEvent({
			v: PROTOCOL_VERSION,
			id: this.#createId(),
			nickname: this.#nickname,
			ts: slot.now,
			kind: 'emoji',
			emoji
		});
		if (!parsed.ok || parsed.value.kind !== 'emoji') {
			this.#releaseSendSlot();
			return { ok: false, code: 'invalid_image' };
		}
		try {
			await this.#sendMedia(parsed.value);
		} catch {
			this.#releaseSendSlot();
			return { ok: false, code: 'send_failed' };
		}
		this.#acceptOwn(parsed.value.id);
		this.#append({
			kind: 'message',
			messageKind: 'emoji',
			v: parsed.value.v,
			id: parsed.value.id,
			nickname: parsed.value.nickname,
			ts: parsed.value.ts,
			emoji: parsed.value.emoji,
			...(parsed.value.text ? { text: parsed.value.text } : {})
		});
		return { ok: true, event: parsed.value };
	}

	async sendImage(
		image: ChatImageEvent['image'],
		text = ''
	): Promise<ChatSendResult<ChatMediaEvent>> {
		const trimmed = text.trim();
		if (trimmed.length > CHAT_MAX_LEN) return { ok: false, code: 'too_long' };
		const slot = this.#reserveSendSlot();
		if (!slot.ok) return slot;
		const parsed = parseChatMediaEvent({
			v: PROTOCOL_VERSION,
			id: this.#createId(),
			nickname: this.#nickname,
			ts: slot.now,
			kind: 'image',
			text: trimmed,
			image
		});
		if (!parsed.ok || parsed.value.kind !== 'image') {
			this.#releaseSendSlot();
			return { ok: false, code: 'invalid_image' };
		}
		try {
			await this.#sendMedia(parsed.value);
		} catch {
			this.#releaseSendSlot();
			return { ok: false, code: 'send_failed' };
		}
		this.#acceptOwn(parsed.value.id);
		this.#append({
			kind: 'message',
			messageKind: 'image',
			v: parsed.value.v,
			id: parsed.value.id,
			nickname: parsed.value.nickname,
			ts: parsed.value.ts,
			text: parsed.value.text,
			image: parsed.value.image
		});
		return { ok: true, event: parsed.value };
	}

	#canAcceptIncoming(id: string): boolean {
		// There is no history to replay, but the same message may still arrive twice.
		if (this.entries.some((entry) => entry.id === id)) return false;
		const now = this.#now();
		// A stale entry must not count towards the window, so prune before counting.
		const recent = this.#inWindow(this.#receivedAt, now, CHAT_FLOOD_WINDOW_MS);
		this.#receivedAt = recent;
		if (recent.length >= CHAT_FLOOD_MAX * MAX_PARTICIPANTS_DEFAULT) return false;
		this.#receivedAt = [...recent, now];
		return true;
	}

	/** Accepts an untrusted broadcast payload; returns false when it is dropped. */
	receive(payload: unknown): boolean {
		const parsed = parseChatEvent(payload);
		if (!parsed.ok) return false;
		const event = parsed.value;
		if (!this.#canAcceptIncoming(event.id)) return false;
		this.#append({ ...event, kind: 'message', messageKind: 'text' });
		return true;
	}

	/** Accepts an untrusted chat_media broadcast payload; returns false when it is dropped. */
	receiveMedia(payload: unknown): boolean {
		const parsed = parseChatMediaEvent(payload);
		if (!parsed.ok) return false;
		const event = parsed.value;
		if (!this.#canAcceptIncoming(event.id)) return false;
		if (event.kind === 'emoji') {
			this.#append({
				kind: 'message',
				messageKind: 'emoji',
				v: event.v,
				id: event.id,
				nickname: event.nickname,
				ts: event.ts,
				emoji: event.emoji,
				...(event.text ? { text: event.text } : {})
			});
			return true;
		}
		this.#append({
			kind: 'message',
			messageKind: 'image',
			v: event.v,
			id: event.id,
			nickname: event.nickname,
			ts: event.ts,
			text: event.text,
			image: event.image
		});
		return true;
	}

	/**
	 * Local presence/host notice. It never goes through `chatEventSchema` or the transport,
	 * and it is not counted by the rate or flood limits: the caller deduplicates transitions.
	 */
	noteSystem(event: ChatSystemKind, nickname: string): void {
		this.#append({
			kind: 'system',
			id: this.#createId(),
			ts: this.#now(),
			event,
			nickname
		});
	}

	/**
	 * Binds the store to a room and restores its local message history.
	 * Idempotent for the same room: repeated calls do not duplicate or reload messages.
	 */
	attachRoom(roomId: string): void {
		const key = CHAT_STORAGE_PREFIX + roomId;
		if (this.#storageKey === key) return;
		this.#storageKey = key;
		this.#restore();
	}

	/** Clears in-memory state for a room switch; persisted history is kept per room. */
	reset(): void {
		this.entries = [];
		this.#ownIds = [];
		this.#receivedAt = [];
		this.#storageKey = null;
	}

	#restore(): void {
		if (!this.#storageKey) return;
		const stored = readStoredChat(this.#storageKey);
		if (!stored) return;
		this.entries = stored.entries;
		this.#ownIds = stored.ownIds;
	}

	#save(): void {
		if (!this.#storageKey) return;
		try {
			const entries = this.messages.filter(
				(entry): entry is ChatTextEntry | ChatEmojiEntry => entry.messageKind !== 'image'
			);
			const payload: StoredChat = {
				entries,
				ownIds: this.#ownIds
			};
			getStorage()?.setItem(this.#storageKey, JSON.stringify(payload));
		} catch {
			// Best effort: persistence loss must not block chat.
		}
	}

	#append(entry: ChatEntry): void {
		// The transport may echo our own message before `send` resolves.
		if (this.entries.some((existing) => existing.id === entry.id)) return;
		this.entries = [...this.entries, entry].slice(-CHAT_BUFFER_MAX);
		this.#save();
	}

	#inWindow(timestamps: readonly number[], now: number, windowMs: number): number[] {
		return timestamps.filter((at) => now - at < windowMs);
	}
}
