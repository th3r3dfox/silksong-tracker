import AES from "crypto-js/aes.js";
import Utf8 from "crypto-js/enc-utf8.js";
import ECB from "crypto-js/mode-ecb.js";
import { describe, expect, test } from "vitest";
import {
  AES_KEY,
  decodeSilksongSave,
  SAVE_FOOTER,
  SAVE_HEADER,
} from "./save-decoder.ts";

/** C# stores the length of a string 7 bits at a time, with the high bit set on all but the last. */
function getLengthPrefix(length: number): readonly number[] {
  return length < 128
    ? [length]
    : [(length % 128) + 128, ...getLengthPrefix(Math.floor(length / 128))];
}

function encodeSave(save: unknown): ArrayBuffer {
  const base64 = AES.encrypt(JSON.stringify(save), Utf8.parse(AES_KEY), {
    mode: ECB,
  }).toString();
  const textEncoder = new TextEncoder();

  return Uint8Array.from([
    ...SAVE_HEADER,
    ...getLengthPrefix(base64.length),
    ...textEncoder.encode(base64),
    ...SAVE_FOOTER,
  ]).buffer;
}

describe("decodeSilksongSave", () => {
  // The text lengths need a length prefix of 1, 2 and 3 bytes.
  test.each([10, 1000, 100_000])(
    "decodes a save with a text of %i characters",
    (length) => {
      const save = {
        playerData: {
          hasDash: true,
          text: "a".repeat(length),
        },
      };
      expect(decodeSilksongSave(encodeSave(save))).toStrictEqual(save);
    },
  );

  test("throws when the file is not a save", () => {
    const { buffer } = new Uint8Array(100);
    expect(() => decodeSilksongSave(buffer)).toThrow(
      "Failed to decode the Silksong save file.",
    );
  });

  test("throws when the file has a save header but no valid data", () => {
    const { buffer } = Uint8Array.from([...SAVE_HEADER, 4, 1, 2, 3, 4, 11]);
    expect(() => decodeSilksongSave(buffer)).toThrow(
      "Failed to decode the Silksong save file.",
    );
  });
});
