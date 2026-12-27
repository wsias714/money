import { Dropbox, DropboxAuth } from "dropbox";
import { DEFAULT_DROPBOX_APP_KEY } from "../config.ts";
import type { Remote, RemoteFile } from "./remote.ts";
import { summary } from "./dbxerr.ts";
import type { DbxError } from "./dbxerr.ts";
import { dropOwnCopy, ours } from "./forget.ts";
export { describeError, isAuthError, isScopeError } from "./dbxerr.ts";

/* Dropbox adapter: OAuth PKCE (no secret anywhere), refresh-token based, scoped by the
   Dropbox app itself to its own app folder ("App folder" access). The only write is `create`:
   a new file, mode "add", no autorename, so it can never replace or edit an existing file. This file
   never moves or deletes anything. */

const K = { appKey: "bm-dbx-appkey", tokens: "bm-dbx-tokens", verifier: "bm-dbx-verifier" };

const get = (k: string) => {
  try {
    return window.localStorage.getItem(k);
  } catch {
    return null;
  }
};
const put = (k: string, v: string | null) => {
  try {
    if (v === null) window.localStorage.removeItem(k);
    else window.localStorage.setItem(k, v);
  } catch {
    /* private mode etc.: the connection just won't persist */
  }
};

export const getAppKey = () => (get(K.appKey) || DEFAULT_DROPBOX_APP_KEY).trim();
export const setAppKey = (k: string) => put(K.appKey, k.trim() || null);

/** Must match a redirect URI registered in the Dropbox app console exactly. */
export const redirectUri = () => `${window.location.origin}${import.meta.env.BASE_URL}`;

interface Tokens { refresh: string }
const tokens = (): Tokens | null => {
  const raw = get(K.tokens);
  if (!raw) return null;
  try {
    const t = JSON.parse(raw) as Tokens;
    return t.refresh ? t : null;
  } catch {
    return null;
  }
};

export const isConnected = () => !!tokens() && !!getAppKey();

/** Sign out and forget this device: revoke the token at Dropbox (best effort, it also kills the refresh
    token), then wipe every trace here: tokens, app key, PKCE verifier, the cached figures, edits still waiting,
    the service worker and its cache. Nothing about the money stays on the phone. */
export async function signOut(): Promise<void> {
  try {
    if (tokens()) await client().authTokenRevoke();
  } catch {
    /* offline or already revoked: still wipe locally; revoke from dropbox.com/account/connected_apps */
  }
  try {
    for (const k of Object.keys(window.localStorage)) if (ours(k)) window.localStorage.removeItem(k);
    window.sessionStorage.clear();
    await dropOwnCopy();
  } catch {
    /* best effort */
  }
}

/** Step 1: a link to Dropbox, which then shows a code to paste here. No redirect page is needed. */
export async function startAuth(): Promise<string> {
  const auth = new DropboxAuth({ clientId: getAppKey() });
  // token_access_type=offline gives a refresh token; scopes are whatever the Dropbox app is set to.
  const url = await auth.getAuthenticationUrl("", undefined, "code", "offline", undefined, "none", true);
  // localStorage, not sessionStorage: iOS may drop the webview while the person is over in Dropbox.
  put(K.verifier, auth.getCodeVerifier());
  return String(url);
}

/** Step 2: the pasted code. */
export async function finishAuthWithCode(code: string): Promise<void> {
  const auth = new DropboxAuth({ clientId: getAppKey() });
  auth.setCodeVerifier(get(K.verifier) ?? "");
  const res = await auth.getAccessTokenFromCode("", code.trim());
  const refresh = (res.result as { refresh_token?: string }).refresh_token;
  if (!refresh) throw new Error("Dropbox didn't return a refresh token. Check the app allows offline access.");
  put(K.tokens, JSON.stringify({ refresh } satisfies Tokens));
  put(K.verifier, null);
}

function client(): Dropbox {
  const t = tokens();
  if (!t) throw new Error("Not connected to Dropbox.");
  return new Dropbox({ auth: new DropboxAuth({ clientId: getAppKey(), refreshToken: t.refresh }) });
}

const isNotFound = (e: unknown) => (e as DbxError)?.status === 409 && summary(e).includes("not_found");

export function dropboxRemote(): Remote {
  const dbx = client();
  return {
    async create(path, text): Promise<void> {
      if (!path.startsWith("/inbox/")) throw new Error("The phone only writes under /inbox/.");
      await dbx.filesUpload({ path, contents: new Blob([text], { type: "application/json" }), mode: { ".tag": "add" }, autorename: false, mute: true });
    },
    async createBlob(path, blob): Promise<void> {
      if (!/^\/inbox\/files\/[0-9a-f-]{36}(-[1-4]\.jpg|\.(pdf|jpg))$/.test(path)) throw new Error("The phone only uploads photos and documents named for their request under /inbox/files/.");
      await dbx.filesUpload({ path, contents: blob, mode: { ".tag": "add" }, autorename: false, mute: true });
    },
    async readBlob(path): Promise<Blob | null> {
      if (!path.startsWith("/desk/")) throw new Error("Only /desk/ files can be opened as a document.");
      try {
        const res = await dbx.filesDownload({ path });
        const blob = (res.result as unknown as { fileBlob: Blob }).fileBlob;
        return new Blob([blob], { type: "application/pdf" });
      } catch (e) {
        if (isNotFound(e)) return null;
        throw e;
      }
    },
    async read(path): Promise<RemoteFile | null> {
      try {
        const res = await dbx.filesDownload({ path });
        const blob = (res.result as unknown as { fileBlob: Blob }).fileBlob;
        return { text: await blob.text(), rev: res.result.rev };
      } catch (e) {
        if (isNotFound(e)) return null;
        throw e;
      }
    },
  };
}
