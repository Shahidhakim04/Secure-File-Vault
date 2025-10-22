// AES-256 Encryption/Decryption using Web Crypto API

export class FileEncryption {
  private static async deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
    // Encode the password
    const encoder = new TextEncoder();
    const passwordData = encoder.encode(password);

    // Import the password as a key
    const baseKey = await window.crypto.subtle.importKey(
      'raw',
      passwordData,
      { name: 'PBKDF2' },
      false,
      ['deriveBits', 'deriveKey']
    );

    // Derive the AES key
    const derivedKey = await window.crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: new Uint8Array(salt),
        iterations: 100000,
        hash: 'SHA-256',
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt']
    );

    return derivedKey;
  }

  static async encryptFile(file: File, password: string): Promise<Blob> {
    try {
      if (!password || password.length < 1) {
        throw new Error('Password is required for encryption');
      }

      console.log('Starting encryption for file:', file.name, 'Size:', file.size, 'bytes');
      
      // Generate random salt and IV
      const salt = window.crypto.getRandomValues(new Uint8Array(16));
      const iv = window.crypto.getRandomValues(new Uint8Array(12));

      console.log('Salt and IV generated');

      // Derive encryption key from password
      const key = await this.deriveKey(password, salt);
      console.log('Encryption key derived successfully');

      // Read file as ArrayBuffer
      const fileBuffer = await file.arrayBuffer();
      console.log('File read as buffer:', fileBuffer.byteLength, 'bytes');

      // Encrypt the file
      const encryptedBuffer = await window.crypto.subtle.encrypt(
        {
          name: 'AES-GCM',
          iv: iv,
        },
        key,
        fileBuffer
      );
      
      console.log('File encrypted successfully, encrypted size:', encryptedBuffer.byteLength, 'bytes');

      // Combine salt + iv + encrypted data
      const resultBuffer = new Uint8Array(
        salt.length + iv.length + encryptedBuffer.byteLength
      );
      resultBuffer.set(salt, 0);
      resultBuffer.set(iv, salt.length);
      resultBuffer.set(new Uint8Array(encryptedBuffer), salt.length + iv.length);

      console.log('Final encrypted file size:', resultBuffer.length, 'bytes');
      
      return new Blob([resultBuffer], { type: 'application/octet-stream' });
    } catch (error) {
      console.error('Encryption error:', error);
      throw new Error('Failed to encrypt file: ' + (error as Error).message);
    }
  }

  static async decryptFile(
    encryptedBlob: Blob,
    password: string,
    originalFileName: string
  ): Promise<Blob> {
    try {
      if (!password || password.length < 1) {
        throw new Error('Password is required for decryption');
      }

      console.log('Starting decryption, blob size:', encryptedBlob.size, 'bytes');

      // Read encrypted data
      const arrayBuffer = await encryptedBlob.arrayBuffer();
      const data = new Uint8Array(arrayBuffer);

      console.log('Data read, total size:', data.length, 'bytes');

      // Verify minimum size
      if (data.length < 28) {
        throw new Error('File is too small to be an encrypted file (minimum 28 bytes required)');
      }

      // Extract salt, IV, and encrypted data
      const salt = data.slice(0, 16);
      const iv = data.slice(16, 28);
      const encryptedData = data.slice(28);

      console.log('Components extracted - Salt: 16 bytes, IV: 12 bytes, Encrypted data:', encryptedData.length, 'bytes');

      // Derive decryption key from password
      const key = await this.deriveKey(password, salt);
      console.log('Decryption key derived successfully');

      // Decrypt the data
      const decryptedBuffer = await window.crypto.subtle.decrypt(
        {
          name: 'AES-GCM',
          iv: iv,
        },
        key,
        encryptedData
      );

      console.log('File decrypted successfully, size:', decryptedBuffer.byteLength, 'bytes');

      return new Blob([decryptedBuffer]);
    } catch (error) {
      console.error('Decryption error:', error);
      if ((error as Error).message.includes('operation-specific reason')) {
        throw new Error('Failed to decrypt file. Wrong password.');
      }
      throw new Error('Failed to decrypt file. Wrong password or corrupted file.');
    }
  }

  static generateSecurePassword(length: number = 32): string {
    const charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*';
    const randomValues = window.crypto.getRandomValues(new Uint8Array(length));
    return Array.from(randomValues)
      .map(x => charset[x % charset.length])
      .join('');
  }
}