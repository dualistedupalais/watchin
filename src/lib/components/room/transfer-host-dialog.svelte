<script lang="ts">
	import {
		Dialog,
		DialogContent,
		DialogDescription,
		DialogFooter,
		DialogHeader,
		DialogTitle,
		DialogTrigger
	} from '#lib/components/ui/dialog/index.js';
	import { ru } from '#lib/i18n/ru';

	interface Props {
		member: { userId: string; nickname: string };
		onTransfer: (userId: string) => Promise<boolean> | boolean | void;
	}

	let { member, onTransfer }: Props = $props();

	let open = $state(false);
	let busy = $state(false);

	async function confirm(): Promise<void> {
		if (busy) return;
		busy = true;
		try {
			const result = await onTransfer(member.userId);
			if (result !== false) open = false;
		} finally {
			busy = false;
		}
	}
</script>

<Dialog bind:open>
	<DialogTrigger>
		{#snippet child({ props })}
			<button type="button" class="btn-outline" data-testid="transfer-host" {...props}>
				{ru.room.transferHostTitle}
			</button>
		{/snippet}
	</DialogTrigger>
	<DialogContent>
		<DialogHeader>
			<DialogTitle>{ru.room.transferHostTitle}</DialogTitle>
			<DialogDescription>{ru.room.transferHostConfirm}</DialogDescription>
			<p class="font-medium text-foreground">{member.nickname}</p>
		</DialogHeader>
		<DialogFooter>
			<button
				type="button"
				class="modal-btn-secondary"
				onclick={() => (open = false)}
				disabled={busy}
			>
				{ru.room.cancel}
			</button>
			<button
				type="button"
				class="modal-btn-primary"
				data-testid="transfer-host-confirm"
				disabled={busy}
				onclick={() => void confirm()}
			>
				{ru.room.transfer}
			</button>
		</DialogFooter>
	</DialogContent>
</Dialog>
