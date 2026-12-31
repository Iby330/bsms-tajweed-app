// The recorder's storage calls, kept in memory so a local recording plays back.
const blobs = new Map<string, string>();
const bucket = {
  upload: async (path: string, blob: Blob) => {
    blobs.set(path, URL.createObjectURL(blob));
    return { data: { path }, error: null };
  },
  createSignedUrl: async (path: string) => ({ data: { signedUrl: blobs.get(path) ?? "" }, error: null }),
  remove: async (paths: string[]) => {
    for (const p of paths) {
      const url = blobs.get(p);
      if (url) URL.revokeObjectURL(url);
      blobs.delete(p);
    }
    return { data: [], error: null };
  },
};
const client = {
  auth: { getUser: async () => ({ data: { user: { id: "review" } }, error: null }) },
  storage: { from: () => bucket },
};
export const supabaseBrowser = () => client;
export const clearSeatCookie = () => {};
