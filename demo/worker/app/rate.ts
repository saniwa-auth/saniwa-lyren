const ofNetwork = (address: string | null, groups: number): string => {
  if (address === null) return "unknown";
  const mapped = /^(?:::|(?:0{1,4}:){5})ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)?.[1];
  if (mapped !== undefined) return mapped;
  if (!address.includes(":")) return address;
  const [head = "", tail] = address.split("::");
  const left = head === "" ? [] : head.split(":");
  const right = tail === undefined || tail === "" ? [] : tail.split(":");
  const written = left.length + right.length + (right.at(-1)?.includes(".") === true ? 1 : 0);
  const zeros = tail === undefined ? [] : Array<string>(Math.max(8 - written, 0)).fill("0");
  const prefix = [...left, ...zeros, ...right].slice(0, groups).map((group) => Number.parseInt(group, 16).toString(16));
  return `${prefix.join(":")}::/${groups * 16}`;
};

// A site is given a /64 of IPv6 or more, so a limit on single addresses would not hold.
export const rateKey = (address: string | null): string => ofNetwork(address, 4);

// A /48 holds 65,536 of those, so the rows of one site are counted together.
export const siteKey = (address: string | null): string => ofNetwork(address, 3);
