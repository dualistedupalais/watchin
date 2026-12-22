<script module lang="ts">
	// Fullscreen mounts a second chat panel; only the newest one owns the live region,
	// otherwise every message is announced twice.
	let liveOwners: string[] = $state([]);
</script>

<script lang="ts">
	import type {
		ChatErrorCode,
		ChatStore,
		ChatSystemEntry,
		ChatMessageEntry
	} from '#lib/chat/chat-store.svelte';
	import { onDestroy, untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { ru } from '#lib/i18n/ru';
	import { CHAT_MAX_LEN } from '#lib/protocol/constants';
	import { formatClockTime } from './format-time';
	import {
		prepareChatImage,
		chatImageBlobUrl,
		chatImageDataUrl,
		type PreparedChatImage
	} from '#lib/chat/image';
	import {
		loadEmojiCatalog,
		getCachedEmojiCatalog,
		filterEmojis,
		emojiSrc,
		type EmojiItem
	} from '#lib/chat/emoji-catalog';
	import {
		DEFAULT_EMOJI_IDS,
		unicodeFromEmojiId,
		splitMessageEmojis,
		type MessagePart
	} from '#lib/chat/emoji-map';

	interface Props {
		chat: ChatStore;
		count?: number;
		onClose?: () => void;
		/** Set false when another mounted panel already announces messages. */
		live?: boolean;
		typingText?: string | null;
		onTypingChange?: (typing: boolean) => void;
	}

	let {
		chat,
		count = 1,
		onClose,
		live = true,
		typingText = null,
		onTypingChange
	}: Props = $props();
	// Two panels can be mounted at once (sidebar + fullscreen), so ids must be per instance.
	const uid = $props.id();
	const headingId = `${uid}-heading`;
	const inputId = `${uid}-input`;
	const errorId = `${uid}-error`;

	let text = $state('');
	let error = $state<string | null>(null);
	let busy = $state(false);
	let listEl = $state<HTMLElement | null>(null);
	let inputEl = $state<HTMLInputElement | null>(null);
	let fileInputEl = $state<HTMLInputElement | null>(null);
	let unseenCount = $state(0);
	let previousLastId: string | undefined;
	let stickToBottom = true;
	let typingTimer: ReturnType<typeof setTimeout> | null = null;

	let emojiOpen = $state(false);
	let emojiQuery = $state('');
	let emojiItems = $state<EmojiItem[] | null>(getCachedEmojiCatalog());
	let emojiLoading = $state(false);
	let emojiLoadError = $state<string | null>(null);
	let emojiVisibleCount = $state(120);

	let pendingImage = $state<{ previewUrl: string; image: PreparedChatImage } | null>(null);
	let imageBusy = $state(false);
	let dragOver = $state(false);
	let lightbox = $state<{ src: string; alt: string } | null>(null);

	const blobUrls = new SvelteSet<string>();

	function makeBlobUrl(image: { mime: string; data: string }): string {
		const url = chatImageBlobUrl(image);
		blobUrls.add(url);
		return url;
	}

	function revokeBlobUrl(url: string | null | undefined): void {
		if (!url) return;
		if (!blobUrls.has(url)) return;
		URL.revokeObjectURL(url);
		blobUrls.delete(url);
	}

	$effect(() => {
		if (!live) return;
		// Untracked: reading the array inside the effect that writes it re-triggers itself.
		untrack(() => liveOwners.push(uid));
		return () =>
			untrack(() => {
				const index = liveOwners.indexOf(uid);
				if (index !== -1) liveOwners.splice(index, 1);
			});
	});
	const announces = $derived(liveOwners[liveOwners.length - 1] === uid);

	const errors: Record<ChatErrorCode, string> = {
		empty: ru.room.chat.errors.empty,
		too_long: ru.room.chat.errors.tooLong,
		rate_limited: ru.room.chat.errors.rateLimited,
		send_failed: ru.room.chat.errors.sendFailed,
		invalid_image: ru.room.chat.errors.invalidImage,
		image_too_large: ru.room.chat.errors.imageTooLarge
	};

	const systemText: Record<ChatSystemEntry['event'], (nickname: string) => string> = {
		joined: ru.room.chat.system.joined,
		left: ru.room.chat.system.left,
		host_changed: ru.room.chat.system.hostChanged
	};

	const defaultEmojiItems: EmojiItem[] = DEFAULT_EMOJI_IDS.map((id) => ({
		id,
		file: `${id}.avif`,
		kw: []
	}));
	const filteredEmojis = $derived(
		emojiQuery.trim() ? (emojiItems ? filterEmojis(emojiItems, emojiQuery) : []) : defaultEmojiItems
	);
	const visibleEmojis = $derived(filteredEmojis.slice(0, emojiVisibleCount));

	function isNearBottom(el: HTMLElement): boolean {
		return el.scrollHeight - el.scrollTop - el.clientHeight < 48;
	}

	function scrollToBottom(behavior: ScrollBehavior = 'auto'): void {
		if (!listEl) return;
		listEl.scrollTo({ top: listEl.scrollHeight, behavior });
	}

	function clearTypingTimer(): void {
		if (!typingTimer) return;
		clearTimeout(typingTimer);
		typingTimer = null;
	}

	function notifyTyping(typing: boolean): void {
		onTypingChange?.(typing);
	}

	function handleInput(): void {
		error = null;
		emojiInsertPos = null;
		const hasText = text.trim().length > 0;
		clearTypingTimer();
		if (hasText) {
			notifyTyping(true);
			typingTimer = setTimeout(() => {
				typingTimer = null;
				notifyTyping(false);
			}, 2000);
		} else {
			notifyTyping(false);
		}
	}

	function handleLogScroll(): void {
		if (!listEl) return;
		const near = isNearBottom(listEl);
		stickToBottom = near;
		if (near) unseenCount = 0;
	}

	function jumpToBottom(): void {
		stickToBottom = true;
		scrollToBottom('smooth');
		unseenCount = 0;
	}

	onDestroy(() => {
		clearTypingTimer();
		notifyTyping(false);
		if (pendingImage) revokeBlobUrl(pendingImage.previewUrl);
		for (const url of blobUrls) URL.revokeObjectURL(url);
		blobUrls.clear();
	});

	$effect(() => {
		if (!lightbox) return;
		const onKey = (event: KeyboardEvent) => {
			if (event.key === 'Escape') closeLightbox();
		};
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	});

	$effect(() => {
		if (typeof window === 'undefined' || !window.visualViewport) return;
		const vv = window.visualViewport;
		const onResize = () => {
			if (!stickToBottom) return;
			const active = document.activeElement;
			if (active !== inputEl) return;
			requestAnimationFrame(() => scrollToBottom('auto'));
		};
		vv.addEventListener('resize', onResize);
		vv.addEventListener('scroll', onResize);
		return () => {
			vv.removeEventListener('resize', onResize);
			vv.removeEventListener('scroll', onResize);
		};
	});

	function resetViewportScroll(): void {
		if (typeof window === 'undefined') return;
		// Mobile browsers can leave a stale keyboard offset after dismissing the keyboard.
		requestAnimationFrame(() => {
			window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
		});
	}

	function handleInputBlur(event: FocusEvent): void {
		const next = event.relatedTarget as Node | null;
		const input = event.currentTarget as HTMLInputElement | null;
		if (next && input?.form?.contains(next)) return;
		// Do not scroll-reset when moving into emoji picker.
		const target = next as HTMLElement | null;
		if (target?.closest?.(`[data-emoji-picker="${uid}"]`)) return;
		resetViewportScroll();
	}

	function handleInputFocus(): void {
		if (!stickToBottom) return;
		// Mobile keyboard opens after focus; scroll after layout settles.
		requestAnimationFrame(() => {
			scrollToBottom('auto');
			requestAnimationFrame(() => scrollToBottom('auto'));
		});
	}

	function setPendingImage(image: PreparedChatImage | null): void {
		if (pendingImage) revokeBlobUrl(pendingImage.previewUrl);
		if (!image) {
			pendingImage = null;
			return;
		}
		pendingImage = { image, previewUrl: makeBlobUrl(image) };
	}

	async function selectImageFile(file: File): Promise<void> {
		if (imageBusy) return;
		imageBusy = true;
		error = null;
		try {
			const result = await prepareChatImage(file);
			if (!result.ok) {
				error = errors[result.code];
				return;
			}
			setPendingImage(result.image);
		} catch {
			error = errors.invalid_image;
		} finally {
			imageBusy = false;
			if (fileInputEl) fileInputEl.value = '';
		}
	}

	function openFilePicker(): void {
		fileInputEl?.click();
	}

	function handleFileChange(event: Event): void {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (file) void selectImageFile(file);
	}

	function handleDragEnter(event: DragEvent): void {
		if (!event.dataTransfer?.types?.includes('Files')) return;
		event.preventDefault();
		dragOver = true;
	}

	function handleDragOver(event: DragEvent): void {
		if (!event.dataTransfer?.types?.includes('Files')) return;
		event.preventDefault();
		event.dataTransfer.dropEffect = 'copy';
		dragOver = true;
	}

	function handleDragLeave(event: DragEvent): void {
		const current = event.currentTarget as HTMLElement | null;
		const related = event.relatedTarget as Node | null;
		if (current && related && current.contains(related)) return;
		dragOver = false;
	}

	function handleDrop(event: DragEvent): void {
		event.preventDefault();
		dragOver = false;
		const file = event.dataTransfer?.files?.[0];
		if (!file) return;
		if (!file.type.startsWith('image/')) {
			error = errors.invalid_image;
			return;
		}
		void selectImageFile(file);
	}

	function handlePaste(event: ClipboardEvent): void {
		const items = event.clipboardData?.items;
		if (!items) return;
		for (const item of items) {
			if (!item.type.startsWith('image/')) continue;
			const file = item.getAsFile();
			if (!file) continue;
			event.preventDefault();
			void selectImageFile(file);
			return;
		}
	}

	async function ensureEmojiCatalog(): Promise<void> {
		if (emojiItems || emojiLoading) return;
		emojiLoading = true;
		emojiLoadError = null;
		try {
			emojiItems = await loadEmojiCatalog();
		} catch {
			emojiLoadError = ru.room.chat.emojiLoadError;
		} finally {
			emojiLoading = false;
		}
	}

	function toggleEmojiPicker(): void {
		emojiOpen = !emojiOpen;
		if (emojiOpen) {
			emojiVisibleCount = 120;
			if (emojiQuery.trim()) void ensureEmojiCatalog();
		}
	}

	function closeEmojiPicker(): void {
		emojiOpen = false;
	}

	function closeEmojiPickerFromX(): void {
		emojiQuery = '';
		emojiVisibleCount = 120;
		emojiOpen = false;
	}

	function handleEmojiSearchInput(event: Event): void {
		emojiQuery = (event.currentTarget as HTMLInputElement).value;
		emojiVisibleCount = 120;
		if (emojiQuery.trim()) void ensureEmojiCatalog();
	}

	function handleEmojiGridScroll(event: Event): void {
		const el = event.currentTarget as HTMLElement;
		if (el.scrollTop + el.clientHeight >= el.scrollHeight - 80) {
			if (emojiVisibleCount < filteredEmojis.length) {
				emojiVisibleCount = Math.min(filteredEmojis.length, emojiVisibleCount + 120);
			}
		}
	}

	let emojiInsertPos: number | null = null;

	function insertEmoji(emojiId: string): void {
		const unicode = unicodeFromEmojiId(emojiId);
		if (!unicode) {
			void sendEmojiSticker(emojiId);
			return;
		}
		const input = inputEl;
		const isCoarse =
			typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
		const start = isCoarse
			? (emojiInsertPos ?? input?.selectionStart ?? text.length)
			: (input?.selectionStart ?? text.length);
		const end = isCoarse
			? (emojiInsertPos ?? input?.selectionEnd ?? text.length)
			: (input?.selectionEnd ?? text.length);
		text = text.slice(0, start) + unicode + text.slice(end);
		const pos = start + unicode.length;
		if (input && !isCoarse) {
			requestAnimationFrame(() => {
				input.focus({ preventScroll: true });
				input.setSelectionRange(pos, pos);
			});
		}
		handleInput();
		emojiInsertPos = pos;
	}

	async function sendEmojiSticker(emojiId: string): Promise<void> {
		if (busy || imageBusy) return;
		busy = true;
		error = null;
		clearTypingTimer();
		notifyTyping(false);
		try {
			const result = await chat.sendEmoji(emojiId);
			if (!result.ok && result.code !== 'empty' && result.code !== 'rate_limited') {
				error = errors[result.code] ?? errors.send_failed;
			}
		} finally {
			busy = false;
			inputEl?.focus({ preventScroll: true });
		}
	}

	function openLightbox(entry: ChatMessageEntry): void {
		if (entry.messageKind !== 'image') return;
		lightbox = {
			src: chatImageDataUrl(entry.image),
			alt: entry.text || ru.room.chat.imageOpen
		};
	}

	function closeLightbox(): void {
		lightbox = null;
	}

	function handleEmojiImgError(event: Event, id: string): void {
		const img = event.currentTarget;
		if (!(img instanceof HTMLImageElement)) return;
		if (img.dataset.fallbackApplied === '1') return;
		img.dataset.fallbackApplied = '1';
		const uni = unicodeFromEmojiId(id);
		if (uni) {
			const span = document.createElement('span');
			span.className = img.className;
			span.textContent = uni;
			span.style.display = 'inline-flex';
			span.style.alignItems = 'center';
			span.style.justifyContent = 'center';
			span.style.lineHeight = '1';
			img.replaceWith(span);
			return;
		}
		img.style.visibility = 'hidden';
	}

	function emojiRender(
		entry: ChatMessageEntry
	):
		| { kind: 'emoji-only'; ids: string[] }
		| { kind: 'mixed'; parts: MessagePart[]; emojiCount: number }
		| null {
		if (entry.messageKind !== 'text') return null;
		const split = splitMessageEmojis(entry.text);
		if (!split) return null;
		const isDesktop =
			typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches;
		const max = isDesktop ? 24 : 8;
		if (split.emojiCount > max) return null;
		const emojiOnly = split.parts.every(
			(p) => p.type === 'emoji' || (p.type === 'text' && p.value.trim() === '')
		);
		if (emojiOnly) {
			const ids = split.parts
				.filter((p): p is { type: 'emoji'; id: string } => p.type === 'emoji')
				.map((p) => p.id);
			return { kind: 'emoji-only', ids };
		}
		return { kind: 'mixed', parts: split.parts, emojiCount: split.emojiCount };
	}

	function emojiSizeClass(count: number): string {
		if (count <= 4) return 'msg-emoji-lg';
		return 'msg-emoji-md';
	}

	async function send(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (busy || imageBusy) return;
		// Keep the mobile keyboard open: refocus synchronously during the user gesture.
		inputEl?.focus({ preventScroll: true });
		busy = true;
		const submitted = text;
		const imageToSend = pendingImage?.image ?? null;
		clearTypingTimer();
		notifyTyping(false);
		try {
			let result: { ok: true } | { ok: false; code: ChatErrorCode };
			if (imageToSend) {
				result = await chat.sendImage(imageToSend, submitted);
			} else {
				const trimmed = submitted.trim();
				if (!trimmed) {
					return;
				}
				result = await chat.send(trimmed);
			}
			if (result.ok) {
				// Keep whatever the user typed while the send was in flight.
				if (text === submitted) text = '';
				setPendingImage(null);
				error = null;
			} else if (result.code !== 'empty' && result.code !== 'rate_limited') {
				error = errors[result.code] ?? errors.send_failed;
			}
		} finally {
			// A rejected send must not leave the composer disabled forever.
			busy = false;
			// Restore focus after the async send so mobile browsers do not leave a viewport gap.
			inputEl?.focus({ preventScroll: true });
		}
	}

	// Follow new messages when the reader is at the bottom, or when they sent the message.
	$effect(() => {
		if (!listEl) return;
		const entries = chat.entries;
		const lastEntry = entries.at(-1);
		if (!lastEntry) {
			previousLastId = undefined;
			unseenCount = 0;
			stickToBottom = true;
			return;
		}
		const lastId = lastEntry.id;

		const wasAtBottom = stickToBottom || isNearBottom(listEl);

		if (lastId === previousLastId) return;
		previousLastId = lastId;

		const own = lastEntry.kind === 'message' ? chat.isOwn(lastEntry) : false;
		if (wasAtBottom || own || entries.length <= 1) {
			stickToBottom = true;
			scrollToBottom(own ? 'smooth' : 'auto');
			unseenCount = 0;
			return;
		}

		stickToBottom = false;
		unseenCount += 1;
	});
</script>

<section
	class="watchin-chat-panel {dragOver ? 'is-dragover' : ''}"
	aria-labelledby={headingId}
	data-testid="chat-panel"
	ondragenter={handleDragEnter}
	ondragover={handleDragOver}
	ondragleave={handleDragLeave}
	ondrop={handleDrop}
>
	<header class="chat-head">
		<h2 id={headingId} class="chat-heading">{ru.room.chat.heading}</h2>
		<span class="chat-count">{count} {ru.room.inRoom}</span>
		{#if onClose}
			<button
				type="button"
				class="icon-btn"
				style="margin-right:0;width:32px;height:32px"
				aria-label={ru.room.close}
				title={ru.room.close}
				onclick={onClose}
			>
				<svg
					class="svg-icon"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="1.5"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<path d="M18 6 6 18" /><path d="m6 6 12 12" />
				</svg>
			</button>
		{/if}
	</header>

	<div
		bind:this={listEl}
		class="chat-log"
		role="log"
		aria-live={announces ? 'polite' : 'off'}
		aria-relevant="additions"
		data-testid="chat-messages"
		onscroll={handleLogScroll}
	>
		{#if chat.entries.length === 0}
			<ul class="chat-list">
				<li class="msg-system" data-testid="chat-empty">{ru.room.chat.empty}</li>
			</ul>
		{:else}
			<ul class="chat-list">
				{#each chat.entries as entry, index (entry.id)}
					{#if entry.kind === 'system'}
						<li class="msg-system" data-testid="chat-system">
							{systemText[entry.event](entry.nickname)}
						</li>
					{:else}
						{@const own = chat.isOwn(entry)}
						{@const prev = chat.entries[index - 1]}
						{@const next = chat.entries[index + 1]}
						{@const showAuthor =
							!prev ||
							prev.kind !== 'message' ||
							prev.nickname !== entry.nickname ||
							chat.isOwn(prev) !== own}
						{@const showTime =
							!next ||
							next.kind !== 'message' ||
							next.nickname !== entry.nickname ||
							chat.isOwn(next) !== own ||
							formatClockTime(next.ts) !== formatClockTime(entry.ts)}
						<li
							class="msg-row {own ? 'msg-row--out' : 'msg-row--in'} {showAuthor
								? ''
								: 'msg-row--grouped'}"
							data-testid="chat-message"
						>
							{#if showAuthor}
								<span class="msg-author">{entry.nickname}</span>
							{/if}
							{#if entry.messageKind === 'emoji'}
								<div
									class="msg-emoji-only msg-emoji-lg {own
										? 'msg-emoji-only--out'
										: 'msg-emoji-only--in'}"
								>
									<img
										class="msg-emoji-img"
										src={emojiSrc(entry.emoji)}
										alt={entry.emoji.replaceAll('_', ' ')}
										loading="lazy"
										decoding="async"
										width="56"
										height="56"
										onerror={(e) => handleEmojiImgError(e, entry.emoji)}
									/>
								</div>
							{:else if entry.messageKind === 'image'}
								<div
									class="msg-bubble msg-bubble--media {own ? 'msg-bubble--out' : 'msg-bubble--in'}"
								>
									<button
										type="button"
										class="msg-image-btn"
										data-testid="chat-image-open"
										aria-label={ru.room.chat.imageOpen}
										onclick={() => openLightbox(entry)}
									>
										<img
											class="msg-image"
											src={chatImageDataUrl(entry.image)}
											alt={entry.text || ru.room.chat.imageOpen}
											loading="lazy"
											decoding="async"
											width={entry.image.width}
											height={entry.image.height}
										/>
									</button>
									{#if entry.text}
										<div class="msg-image-caption">{entry.text}</div>
									{/if}
								</div>
							{:else}
								{@const render = emojiRender(entry)}
								{#if render?.kind === 'emoji-only'}
									<div
										class="msg-emoji-only {emojiSizeClass(render.ids.length)} {own
											? 'msg-emoji-only--out'
											: 'msg-emoji-only--in'}"
										data-testid="chat-emoji-message"
									>
										{#each render.ids as eid, i (`${entry.id}-${i}`)}
											<img
												class="msg-emoji-img"
												src={emojiSrc(eid)}
												alt=""
												loading="lazy"
												decoding="async"
												width="48"
												height="48"
												onerror={(e) => handleEmojiImgError(e, eid)}
											/>
										{/each}
									</div>
								{:else if render?.kind === 'mixed'}
									<div
										class="msg-bubble msg-bubble--mixed msg-emoji-md {own
											? 'msg-bubble--out'
											: 'msg-bubble--in'}"
									>
										{#each render.parts as part, i (`${entry.id}-p-${i}`)}
											{#if part.type === 'emoji'}
												<img
													class="msg-emoji-inline"
													src={emojiSrc(part.id)}
													alt=""
													loading="lazy"
													decoding="async"
													width="28"
													height="28"
													onerror={(e) => handleEmojiImgError(e, part.id)}
												/>
											{:else}
												<span class="msg-text-seg">{part.value}</span>
											{/if}
										{/each}
									</div>
								{:else}
									<div class="msg-bubble {own ? 'msg-bubble--out' : 'msg-bubble--in'}">
										{entry.text}
									</div>
								{/if}
							{/if}
							{#if showTime}
								<time class="msg-time">{formatClockTime(entry.ts)}</time>
							{/if}
						</li>
					{/if}
				{/each}
			</ul>
		{/if}
	</div>

	{#if unseenCount > 0}
		<button type="button" class="chat-jump" onclick={jumpToBottom} data-testid="chat-jump">
			<svg
				class="svg-icon"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="1.5"
				stroke-linecap="round"
				stroke-linejoin="round"
				aria-hidden="true"
			>
				<path d="M12 5v14" /><path d="m19 12-7 7-7-7" />
			</svg>
			<span>{ru.room.chat.newMessages(unseenCount)}</span>
		</button>
	{/if}

	{#if typingText}
		<p class="chat-typing" data-testid="chat-typing" aria-live="polite">{typingText}</p>
	{/if}

	{#if pendingImage}
		<div class="chat-attach-preview" data-testid="chat-image-preview">
			<img
				class="chat-attach-preview-img"
				src={pendingImage.previewUrl}
				alt={ru.room.chat.imagePreview}
				width={pendingImage.image.width}
				height={pendingImage.image.height}
			/>
			<button
				type="button"
				class="chat-attach-remove"
				data-testid="chat-image-remove"
				aria-label={ru.room.chat.removeImage}
				title={ru.room.chat.removeImage}
				onclick={() => setPendingImage(null)}
			>
				<svg
					class="svg-icon"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="1.5"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<path d="M18 6 6 18" /><path d="m6 6 12 12" />
				</svg>
			</button>
		</div>
	{/if}

	{#if emojiOpen}
		<div
			class="chat-emoji-picker"
			id={`${uid}-emoji-picker`}
			data-emoji-picker={uid}
			data-testid="chat-emoji-picker"
		>
			<div class="chat-emoji-search-row">
				<svg
					class="svg-icon chat-emoji-search-icon"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="1.5"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
				</svg>
				<input
					type="search"
					class="chat-emoji-search"
					data-testid="chat-emoji-search"
					value={emojiQuery}
					oninput={handleEmojiSearchInput}
					placeholder={ru.room.chat.emojiSearchPlaceholder}
					aria-label={ru.room.chat.emojiSearch}
					autocomplete="off"
					spellcheck="false"
				/>
				<button
					type="button"
					class="chat-emoji-close"
					aria-label={ru.room.close}
					title={ru.room.close}
					onclick={closeEmojiPickerFromX}
				>
					<svg
						class="svg-icon"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="1.5"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
					>
						<path d="M18 6 6 18" /><path d="m6 6 12 12" />
					</svg>
				</button>
			</div>
			<div class="chat-emoji-grid" onscroll={handleEmojiGridScroll}>
				{#if emojiLoading}
					<p class="chat-emoji-state">{ru.room.chat.emojiLoading}</p>
				{:else if emojiLoadError}
					<p class="chat-emoji-state">{emojiLoadError}</p>
				{:else if visibleEmojis.length === 0}
					<p class="chat-emoji-state">{ru.room.chat.emojiEmpty}</p>
				{:else}
					{#each visibleEmojis as item (item.id)}
						<button
							type="button"
							class="chat-emoji-item"
							data-testid="chat-emoji-option"
							data-emoji-id={item.id}
							title={item.id.replaceAll('_', ' ')}
							aria-label={item.id.replaceAll('_', ' ')}
							onmousedown={(e) => e.preventDefault()}
							onclick={() => insertEmoji(item.id)}
						>
							<img
								src={emojiSrc(item.id)}
								alt=""
								loading="lazy"
								decoding="async"
								width="28"
								height="28"
								class="chat-emoji-img"
								onerror={(e) => handleEmojiImgError(e, item.id)}
							/>
						</button>
					{/each}
				{/if}
			</div>
		</div>
	{/if}

	<form class="chat-form" novalidate onsubmit={send}>
		<input
			bind:this={fileInputEl}
			type="file"
			accept="image/jpeg,image/png,image/webp,image/gif"
			class="sr-only"
			data-testid="chat-attach-input"
			tabindex="-1"
			aria-hidden="true"
			onchange={handleFileChange}
		/>
		<button
			type="button"
			class="chat-tool-btn"
			data-testid="chat-attach"
			aria-label={ru.room.chat.attachImage}
			title={ru.room.chat.attachImage}
			disabled={busy || imageBusy}
			onclick={openFilePicker}
		>
			<svg
				class="svg-icon"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="1.5"
				stroke-linecap="round"
				stroke-linejoin="round"
				aria-hidden="true"
			>
				<path
					d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"
				/>
			</svg>
		</button>
		<button
			type="button"
			class="chat-tool-btn {emojiOpen ? 'is-active' : ''}"
			data-testid="chat-emoji"
			aria-label={ru.room.chat.emoji}
			title={ru.room.chat.emoji}
			aria-expanded={emojiOpen}
			aria-controls={emojiOpen ? `${uid}-emoji-picker` : undefined}
			disabled={busy || imageBusy}
			onclick={toggleEmojiPicker}
		>
			<svg
				class="svg-icon"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="1.5"
				stroke-linecap="round"
				stroke-linejoin="round"
				aria-hidden="true"
			>
				<circle cx="12" cy="12" r="9" />
				<path d="M8 14s1.5 2 4 2 4-2 4-2" />
				<path d="M9 9h.01" /><path d="M15 9h.01" />
			</svg>
		</button>
		<label class="sr-only" for={inputId}>{ru.room.chat.inputLabel}</label>
		<input
			id={inputId}
			bind:this={inputEl}
			data-testid="chat-input"
			class="chat-input"
			bind:value={text}
			oninput={handleInput}
			onfocus={handleInputFocus}
			onblur={handleInputBlur}
			onpaste={handlePaste}
			placeholder={ru.room.chat.placeholder}
			autocomplete="off"
			maxlength={CHAT_MAX_LEN}
			aria-invalid={error !== null}
			aria-describedby={error === null ? undefined : errorId}
		/>
		<button
			type="submit"
			class="chat-send"
			data-testid="chat-send"
			aria-label={ru.room.chat.send}
			title={ru.room.chat.send}
			disabled={busy || imageBusy}
		>
			<svg
				class="svg-icon"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="1.5"
				stroke-linecap="round"
				stroke-linejoin="round"
				aria-hidden="true"
			>
				<path d="M5 12h14" /><path d="m12 5 7 7-7 7" />
			</svg>
		</button>
	</form>

	{#if error}
		<p
			id={errorId}
			data-testid="chat-error"
			class="join-hint"
			style="padding:0 var(--sp-16) var(--sp-12)"
			role="alert"
		>
			{error}
		</p>
	{/if}
</section>

{#if lightbox}
	<div
		class="chat-lightbox"
		data-testid="chat-image-lightbox"
		role="dialog"
		aria-modal="true"
		aria-label={ru.room.chat.imageOpen}
		tabindex="-1"
		onclick={(e) => {
			if (e.target === e.currentTarget) closeLightbox();
		}}
		onkeydown={(e) => {
			if (e.key === 'Escape') closeLightbox();
		}}
	>
		<button
			type="button"
			class="chat-lightbox-close"
			aria-label={ru.room.chat.imageClose}
			title={ru.room.chat.imageClose}
			onclick={closeLightbox}
		>
			<svg
				class="svg-icon"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="1.5"
				stroke-linecap="round"
				stroke-linejoin="round"
				aria-hidden="true"
			>
				<path d="M18 6 6 18" /><path d="m6 6 12 12" />
			</svg>
		</button>
		<img class="chat-lightbox-img" src={lightbox.src} alt={lightbox.alt} />
	</div>
{/if}
