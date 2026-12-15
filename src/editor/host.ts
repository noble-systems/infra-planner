// What claude.ai offers when the app runs as an artifact: downloads, and a private store for
// each viewer. Anywhere else these return null.

interface DocSnap { id: string; exists: boolean; data(): Record<string, unknown> | undefined }
interface DocRef {
  get(): Promise<DocSnap>;
  set(data: Record<string, unknown>): Promise<void>;
  delete(): Promise<void>;
}
interface CollRef { doc(id: string): DocRef; get(): Promise<{ docs: DocSnap[] }> }
interface Db { collection(path: string): CollRef }
interface Downloads { save(r: { filename: string; data: string | Blob }): Promise<{ status: string }> }
interface User { id(): Promise<string | null> }
interface Claude { use(name: string): Promise<unknown> }

const claude = (): Claude | null => (globalThis as { claude?: Claude }).claude || null;

export const inArtifact = () => !!claude()?.use;

let downloads: Promise<Downloads | null> | null = null;
export function getDownloads(): Promise<Downloads | null> {
  const c = claude();
  if (!c) return Promise.resolve(null);
  downloads ||= c.use("downloads").then(d => (d as Downloads) || null, () => null);
  return downloads;
}

export interface Cloud {
  docs: CollRef;
}

let cloud: Promise<Cloud | null> | null = null;
export function getCloud(): Promise<Cloud | null> {
  const c = claude();
  if (!c) return Promise.resolve(null);
  cloud ||= (async () => {
    try {
      const [db, user] = (await Promise.all([c.use("db"), c.use("user")])) as [Db | null, User | null];
      if (!db || !user) return null;
      const id = await user.id();
      if (!id) return null;
      return { docs: db.collection("data/users/" + id) };
    } catch {
      return null;
    }
  })();
  return cloud;
}

export function errorCode(e: unknown): string {
  return (e && typeof e === "object" && "code" in e && typeof (e as { code: unknown }).code === "string") ? (e as { code: string }).code : "unavailable";
}
