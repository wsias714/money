import { describeError, dropboxRemote, isAuthError, isScopeError } from "./dropbox.ts";
import { sendToInbox } from "./inbox.ts";
import type { Payload } from "./inbox.ts";

/** The phone's one write: a new file under inbox/. Returns "" or a message to show. */
export async function sendAnswer(p: Payload): Promise<string> {
  try {
    await sendToInbox(dropboxRemote(), p);
    return "";
  } catch (e) {
    if (isScopeError(e)) return "This Dropbox login is read-only. Open Settings, sign out, and connect again to allow answers.";
    if (isAuthError(e)) return "Dropbox login expired. Open Settings and reconnect.";
    return `Not sent: ${describeError(e)}`;
  }
}
