CREATE TABLE `visits` (
	`owner` text NOT NULL,
	`id` text NOT NULL,
	`city` text NOT NULL,
	`day` text NOT NULL,
	`note` text NOT NULL,
	PRIMARY KEY(`owner`, `id`)
);
