import { describeError, dropboxRemote, isAuthError, isScopeError } from "./dropbox.ts";
import { sendNoteToInbox, sendTaxDocToInbox, sendToInbox } from "./inbox.ts";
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

/** A note and its photos. Same messages as sendAnswer. */
export async function sendNote(p: Payload, photos: Blob[]): Promise<string> {
  try {
    await sendNoteToInbox(dropboxRemote(), p, photos);
    return "";
  } catch (e) {
    if (isScopeError(e)) return "This Dropbox login is read-only. Open Settings, sign out, and connect again to allow notes.";
    if (isAuthError(e)) return "Dropbox login expired. Open Settings and reconnect.";
    return `Not sent: ${describeError(e)}`;
  }
}

/** A tax document and its request. Same messages as sendAnswer. */
export async function sendTaxDoc(p: Payload, file: Blob): Promise<string> {
  try {
    await sendTaxDocToInbox(dropboxRemote(), p, file);
    return "";
  } catch (e) {
    if (isScopeError(e)) return "This Dropbox login is read-only. Open Settings, sign out, and connect again to allow uploads.";
    if (isAuthError(e)) return "Dropbox login expired. Open Settings and reconnect.";
    return `Not sent: ${describeError(e)}`;
  }
}
