export const limits = { url: 8192, body: 16384, header: 8192 } as const;

export const readBody = async (request: Request): Promise<Uint8Array | undefined> => {
  const bytes = new Uint8Array(limits.body);
  let length = 0;
  if (request.body === null) return bytes.subarray(0, 0);
  const reader = request.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return bytes.subarray(0, length);
    if (length + value.length > limits.body) {
      await reader.cancel();
      return undefined;
    }
    bytes.set(value, length);
    length += value.length;
  }
};
