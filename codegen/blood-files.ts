import type { SourceFile } from "./observe-native.ts";

// Blood's build rejects a source file over 16 MiB, and its check does not.
export const BLOOD_FILE_BYTES = 8 * 1024 * 1024;

export const splitBloodFiles = (
  header: string,
  blocks: readonly string[],
  limit: number,
): readonly SourceFile[] => {
  const headerBytes = Buffer.byteLength(`${header}\n`);
  const groups: (readonly string[])[] = [];
  let group: string[] = [];
  let bytes = headerBytes;
  for (const block of blocks) {
    const added = Buffer.byteLength(`\n\n${block}`);
    if (headerBytes + added > limit) {
      throw new Error(`a block of the Blood program does not fit in a file of ${limit} bytes`);
    }
    if (bytes + added > limit) {
      groups.push(group);
      group = [];
      bytes = headerBytes;
    }
    group.push(block);
    bytes += added;
  }
  groups.push(group);
  return groups.map((held, index) => ({
    name: index === 0 ? "main.blood" : `part_${index + 1}.blood`,
    text: `${[header, ...held].join("\n\n")}\n`,
  }));
};
