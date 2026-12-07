import { createClient } from '@libsql/client';

const { DATABASE_URL, DATABASE_AUTH_TOKEN } = process.env;
if (!DATABASE_URL) throw new Error('DATABASE_URL is not set.');

const client = createClient({ url: DATABASE_URL, authToken: DATABASE_AUTH_TOKEN });
try {
	const updates = await client.batch(
		['folders', 'pages'].map(
			(table) => `UPDATE ${table}
				SET icon = CASE icon
					WHEN 'clinical' THEN 'heart-pulse'
					WHEN 'equipment' THEN 'briefcase-medical'
					WHEN 'training' THEN 'book-open'
				END
				WHERE icon IN ('clinical', 'equipment', 'training')`
		),
		'write'
	);
	console.log(
		`Updated ${updates.reduce((count, result) => count + result.rowsAffected, 0)} icons.`
	);
} finally {
	client.close();
}
