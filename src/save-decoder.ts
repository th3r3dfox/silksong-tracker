// The Web Crypto API does not support AES-ECB, since it is considered insecure. However, that is
// what Unity uses, so we use the "crypto-js" external library to handle the decryption.

// Only the modules that are needed are imported, since the full library includes many unused
// ciphers.
import AES from "crypto-js/aes.js";
import CryptoJS from "crypto-js/core.js";
import Base64 from "crypto-js/enc-base64.js";
import Utf8 from "crypto-js/enc-utf8.js";
import ECB from "crypto-js/mode-ecb.js";
import Pkcs7 from "crypto-js/pad-pkcs7.js";

/** Every save is a string serialized by the C# BinaryFormatter, which starts with this header. */
export const SAVE_HEADER = new Uint8Array([
  0, 1, 0, 0, 0, 255, 255, 255, 255, 1, 0, 0, 0, 0, 0, 0, 0, 6, 1, 0, 0, 0,
]);

/** The BinaryFormatter "MessageEnd" record, which ends the file. */
export const SAVE_FOOTER = new Uint8Array([11]);

/** The AES key used by Silksong to encrypt saves. */
export const AES_KEY = "UKu52ePUBwetZ9wNX88o54dnfKRu0T1l";

function hasSaveHeader(bytes: Uint8Array): boolean {
  return SAVE_HEADER.every((byte, i) => bytes[i] === byte);
}

/** Removes the header, the length prefix of the string and the footer from the .dat file. */
function removeHeader(bytes: Uint8Array) {
  if (!hasSaveHeader(bytes)) {
    throw new Error("Not a Silksong save file.");
  }

  const withoutHeader = bytes.subarray(SAVE_HEADER.length, -SAVE_FOOTER.length);

  // C# stores the length of a string 7 bits at a time, with the high bit set on all but the last.
  let lastPrefixByte = 0;
  // eslint-disable-next-line no-bitwise
  while (((withoutHeader[lastPrefixByte] ?? 0) & 0x80) !== 0) {
    lastPrefixByte++;
  }

  return withoutHeader.subarray(lastPrefixByte + 1);
}

function decryptSave(arrayBuffer: ArrayBuffer): unknown {
  const bytes = new Uint8Array(arrayBuffer);

  // Step 1: Remove Unity/C# header
  const bytesWithoutHeader = removeHeader(bytes);

  // Step 2: The string is Base64 text, so it is ASCII
  const textDecoder = new TextDecoder();
  const b64String = textDecoder.decode(bytesWithoutHeader);

  // Step 3: Decrypt AES ECB PKCS7
  const encryptedWords = Base64.parse(b64String);
  const cipherParams = CryptoJS.lib.CipherParams.create({
    ciphertext: encryptedWords,
  });
  const key = Utf8.parse(AES_KEY);

  const decrypted = AES.decrypt(cipherParams, key, {
    mode: ECB,
    padding: Pkcs7,
  });

  const jsonString = Utf8.stringify(decrypted);
  return JSON.parse(jsonString);
}

/** Decodes a Hollow Knight: Silksong .dat save file. */
export function decodeSilksongSave(arrayBuffer: ArrayBuffer): unknown {
  try {
    return decryptSave(arrayBuffer);
  } catch (error) {
    throw new Error("Failed to decode the Silksong save file.", {
      cause: error,
    });
  }
}
