const ID_ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";
/** Unambiguous characters for codes people read aloud (no 0/O, 1/I/L). */
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function randomString(length: number, alphabet: string): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return out;
}

/** Random document id (20 chars, ~103 bits). */
export const newId = (): string => randomString(20, ID_ALPHABET);

/** Six-character join code, e.g. "K7QF3M". */
export const newJoinCode = (): string => randomString(6, CODE_ALPHABET);
