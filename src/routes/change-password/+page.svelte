<script lang="ts">
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
</script>

<svelte:head>
	<title>Change password | EFRT Handbook</title>
</svelte:head>

<section class="account-panel" aria-labelledby="change-password-heading">
	<h1 id="change-password-heading">Change password</h1>
	<form class="mt-4 space-y-4" method="POST" action={resolve('/change-password')}>
		{#if form?.error}
			<p id="password-error" role="alert">{form.error}</p>
		{/if}
		<p>
			<label for="password" class="mb-1 block">New password</label>
			<Input
				id="password"
				class="h-auto min-h-12 md:text-base"
				name="password"
				type="password"
				autocomplete="new-password"
				enterkeyhint="next"
				aria-invalid={form?.field === 'password'}
				aria-describedby={form?.field === 'password' ? 'password-error' : undefined}
				required
			/>
		</p>
		<p>
			<label for="confirm-password" class="mb-1 block">Confirm new password</label>
			<Input
				id="confirm-password"
				class="h-auto min-h-12 md:text-base"
				name="confirmPassword"
				type="password"
				autocomplete="new-password"
				enterkeyhint="done"
				aria-invalid={form?.field === 'confirm-password'}
				aria-describedby={form?.field === 'confirm-password' ? 'password-error' : undefined}
				required
			/>
		</p>
		<Button type="submit">Change password</Button>
		<Button href={resolve('/')} variant="outline">Cancel</Button>
	</form>
</section>
