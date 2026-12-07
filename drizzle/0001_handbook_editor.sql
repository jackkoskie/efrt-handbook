CREATE TABLE `handbook_aliases` (
	`path` text PRIMARY KEY NOT NULL,
	`entry_id` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `handbook_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	`sort_mode` text DEFAULT 'asc' NOT NULL
);
--> statement-breakpoint
ALTER TABLE `folders` ADD `hidden` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `folders` ADD `position` integer;--> statement-breakpoint
ALTER TABLE `folders` ADD `sort_mode` text DEFAULT 'asc' NOT NULL;--> statement-breakpoint
ALTER TABLE `pages` ADD `hidden` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `pages` ADD `position` integer;