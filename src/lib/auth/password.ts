import crypto from "crypto";
import { hash, verify, type Options } from "@node-rs/argon2";

// Numeric value 2 corresponds to @node-rs/argon2 Algorithm.Argon2id (avoiding const-enum isolatedModules error)
const ARGON2ID_ALGORITHM: NonNullable<Options["algorithm"]> = 2;

export const ARGON2_HASH_OPTIONS: Options = {
  algorithm: ARGON2ID_ALGORITHM,
  memoryCost: 19_456, // 19 MiB (OWASP baseline)
  timeCost: 2,
  parallelism: 1,
  outputLen: 32,
};

let dummyHashPromise: Promise<string> | null = null;

function getDummyPasswordHash(): Promise<string> {
  if (!dummyHashPromise) {
    const randomEntropy = crypto.randomBytes(32).toString("hex");
    dummyHashPromise = hash(randomEntropy, ARGON2_HASH_OPTIONS);
  }
  return dummyHashPromise;
}

export async function hashPassword(plainPassword: string): Promise<string> {
  if (!plainPassword || plainPassword.length === 0) {
    throw new Error("Password cannot be empty.");
  }
  return hash(plainPassword, ARGON2_HASH_OPTIONS);
}

export async function verifyPassword(
  storedHash: string,
  plainPassword: string,
): Promise<boolean> {
  if (!storedHash || !plainPassword) {
    return false;
  }
  try {
    return await verify(storedHash, plainPassword, ARGON2_HASH_OPTIONS);
  } catch {
    return false;
  }
}

/**
 * Always executes an Argon2id verification pass even when no matching user exists,
 * preventing timing differences from leaking whether an email/username is registered.
 */
export async function verifyPasswordConstantTime(
  storedHash: string | null | undefined,
  plainPassword: string,
): Promise<boolean> {
  if (!storedHash) {
    const dummy = await getDummyPasswordHash();
    await verifyPassword(dummy, plainPassword || "dummy-probe-input");
    return false;
  }
  return verifyPassword(storedHash, plainPassword);
}
