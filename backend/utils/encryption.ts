import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

function getEncryptionKey(): Buffer {
    const rawSecret =
        process.env.ENCRYPTION_KEY ||
        process.env.JWT_SECRET ||
        'billscale-fallback-dev-encryption-key-change-me';
    return crypto.createHash('sha256').update(rawSecret).digest();
}

/**
 * Encrypts a sensitive credential string using AES-256-GCM.
 */
export function encryptSecret(plaintext: string): string {
    if (!plaintext) return '';
    const key = getEncryptionKey();
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `enc:v1:${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

/**
 * Decrypts a value produced by encryptSecret.
 */
export function decryptSecret(stored: string): string {
    if (!stored) return '';
    if (!stored.startsWith('enc:v1:')) {
        return stored;
    }
    const parts = stored.split(':');
    if (parts.length !== 5) return '';

    const iv = Buffer.from(parts[2], 'base64');
    const authTag = Buffer.from(parts[3], 'base64');
    const ciphertext = Buffer.from(parts[4], 'base64');

    const key = getEncryptionKey();
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
}

/**
 * Returns a masked representation suitable for UI display (e.g., "•••••••8F2A").
 */
export function maskSecret(plainOrEncrypted?: string): string {
    if (!plainOrEncrypted) return '';
    let plain = plainOrEncrypted;
    try {
        plain = decryptSecret(plainOrEncrypted);
    } catch {
        return '••••••••';
    }
    if (!plain) return '';
    if (plain.length <= 4) return '••••';
    return `••••••••${plain.slice(-4)}`;
}
