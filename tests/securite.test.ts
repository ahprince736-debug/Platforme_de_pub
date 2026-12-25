import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { companyScope } from "../src/lib/access";
import { decrypt, encrypt } from "../src/lib/crypto";

process.env.ENCRYPTION_KEY = randomBytes(32).toString("base64");

test("un jeton chiffré est illisible puis récupérable", () => {
  const sealed = encrypt("jeton-secret");
  assert.ok(!sealed.includes("jeton-secret"));
  assert.equal(decrypt(sealed), "jeton-secret");
});

test("un jeton altéré est rejeté", () => {
  const raw = Buffer.from(encrypt("jeton"), "base64");
  raw[raw.length - 1] ^= 1;
  assert.throws(() => decrypt(raw.toString("base64")));
});

test("un collaborateur est limité à ses affectations actives", () => {
  const scope = companyScope({ id: "u1", role: "COLLABORATOR" } as Parameters<typeof companyScope>[0]);
  assert.deepEqual(scope, { status: "ACTIVE", members: { some: { userId: "u1", status: "ACTIVE" } } });
});
