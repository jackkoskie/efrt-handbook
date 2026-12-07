<script lang="ts">
	import { resolve } from '$app/paths';
	import { Eye, EyeOff } from '@lucide/svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let showPassword = $state(false);
</script>

<svelte:head>
	<title>Sign in | EFRT Handbook</title>
</svelte:head>

<section class="account-panel" aria-labelledby="sign-in-heading">
	<h1 id="sign-in-heading">Sign in</h1>
	{#if data.passwordChanged}
		<p class="mt-4 rounded-[0.375rem] bg-handbook-surface p-3 text-[0.875rem]" role="status">
			Password changed. Sign in with your new password.
		</p>
	{/if}
	<form class="mt-4 grid gap-4" method="POST" action={resolve('/login')}>
		{#if form?.error}
			<p class="rounded-[0.375rem] bg-[#fef2f2] p-3 text-[0.875rem] text-[#991b1b]" role="alert">
				{form.error}
			</p>
		{/if}
		<div class="grid min-w-0 gap-1.5">
			<label class="text-[0.875rem] font-semibold" for="username">Username</label>
			<Input
				id="username"
				name="username"
				class="h-auto min-h-12 md:text-base"
				autocomplete="username"
				autocapitalize="none"
				autocorrect="off"
				spellcheck="false"
				enterkeyhint="next"
				value={form?.username ?? ''}
				required
			/>
		</div>
		<div class="grid min-w-0 gap-1.5">
			<label class="text-[0.875rem] font-semibold" for="password">Password</label>
			<div class="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
				<Input
					id="password"
					name="password"
					class="h-auto min-h-12 md:text-base"
					type={showPassword ? 'text' : 'password'}
					autocomplete="current-password"
					autocapitalize="none"
					spellcheck="false"
					enterkeyhint="done"
					required
				/>
				<Button
					type="button"
					variant="outline"
					size="icon"
					class="size-11"
					aria-label={showPassword ? 'Hide password' : 'Show password'}
					aria-controls="password"
					onclick={() => (showPassword = !showPassword)}
				>
					{#if showPassword}
						<EyeOff aria-hidden="true" />
					{:else}
						<Eye aria-hidden="true" />
					{/if}
				</Button>
			</div>
		</div>
		<Button type="submit" class="h-auto min-h-11 w-full">Sign in</Button>
	</form>
	<p class="mt-4 text-[0.875rem] text-handbook-muted">
		Contact your administrator if you need a password reset.
	</p>
</section>
