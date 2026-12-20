export const maxCreative = 25 * 1024 * 1024;
export type Creative = {
  creative_file_name: string;
  creative_size_bytes: number;
  creative_sha256: string;
};
export async function fingerprint(file: File): Promise<Creative> {
  if (file.size > maxCreative) throw Error("Choose a file of 25 MiB or less.");
  if (!file.size) throw Error("This file is empty.");
  const bytes = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return {
    creative_file_name: file.name,
    creative_size_bytes: file.size,
    creative_sha256: Array.from(new Uint8Array(bytes), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join(""),
  };
}
