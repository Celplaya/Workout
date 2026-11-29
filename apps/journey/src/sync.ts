import PocketBase from "pocketbase";

export const POCKETBASE_URL = window.location.origin;

export const pb = new PocketBase(POCKETBASE_URL);

const USER_STATE_COLLECTION = "journey_state";
const SAVE_DEBOUNCE_MS = 1000;

export function isLoggedIn(): boolean {
  return pb.authStore.isValid;
}

export function onAuthChange(callback: (loggedIn: boolean) => void): () => void {
  return pb.authStore.onChange(() => callback(pb.authStore.isValid), true);
}

export async function login(email: string, password: string): Promise<void> {
  await pb.collection("users").authWithPassword(email, password);
}

export function logout(): void {
  pb.authStore.clear();
}

async function findUserStateRecord() {
  const userId = pb.authStore.record?.id;
  if (!userId) throw new Error("Not authenticated");
  const result = await pb.collection(USER_STATE_COLLECTION).getList(1, 1, {
    filter: pb.filter("owner = {:userId}", { userId }),
  });
  return result.items[0] ?? null;
}

export async function loadState<T>(fallback: T): Promise<{ recordId: string; data: T }> {
  const userId = pb.authStore.record?.id;
  if (!userId) throw new Error("Not authenticated");

  const existing = await findUserStateRecord();
  if (existing) {
    return { recordId: existing.id, data: (existing.data as T) ?? fallback };
  }

  const created = await pb.collection(USER_STATE_COLLECTION).create({
    owner: userId,
    data: fallback,
  });
  return { recordId: created.id, data: fallback };
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;

export function saveState(recordId: string, data: unknown): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    pb.collection(USER_STATE_COLLECTION)
      .update(recordId, { data })
      .catch((err) => {
        console.error("Sync: failed to save app state", err);
      });
  }, SAVE_DEBOUNCE_MS);
}
