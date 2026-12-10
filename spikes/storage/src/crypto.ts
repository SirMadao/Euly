import sodium from 'libsodium-wrappers-sumo';

export async function cryptoBenchmark(memMiB = 64, ops = 3) {
  await sodium.ready;
  const salt = sodium.randombytes_buf(sodium.crypto_pwhash_SALTBYTES);
  let t = performance.now();
  const key = sodium.crypto_pwhash(
    32,
    'correct horse battery staple',
    salt,
    ops,
    memMiB * 1024 * 1024,
    sodium.crypto_pwhash_ALG_ARGON2ID13
  );
  const argonMs = performance.now() - t;

  const record = new TextEncoder().encode('x'.repeat(1024));
  const boxes: Array<{ n: Uint8Array; c: Uint8Array }> = [];
  t = performance.now();
  for (let i = 0; i < 1000; i++) {
    const n = sodium.randombytes_buf(sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES);
    boxes.push({ n, c: sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(record, null, null, n, key) });
  }
  const encMs = performance.now() - t;
  t = performance.now();
  for (const b of boxes) sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(null, b.c, null, b.n, key);
  const decMs = performance.now() - t;
  return { argon2id: `${memMiB} MiB, ${ops} passes`, argonMs: Math.round(argonMs), encrypt1000Ms: Math.round(encMs), decrypt1000Ms: Math.round(decMs) };
}
