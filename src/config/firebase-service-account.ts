import type { ServiceAccount } from 'firebase-admin/app';

/**
 * Reads the key file of a Firebase service account, encoded in base64. Throws
 * if it is not one, without its content in the message: it is a secret.
 */
export function parseServiceAccount(encoded: string): ServiceAccount {
  let key: Record<string, unknown> | null;
  try {
    key = JSON.parse(
      Buffer.from(encoded, 'base64').toString('utf8'),
    ) as typeof key;
  } catch {
    key = null;
  }
  const projectId = key?.project_id;
  const clientEmail = key?.client_email;
  const privateKey = key?.private_key;
  if (
    typeof projectId !== 'string' ||
    typeof clientEmail !== 'string' ||
    typeof privateKey !== 'string'
  ) {
    throw new Error('Not a Firebase service account key in base64');
  }
  return { projectId, clientEmail, privateKey };
}
