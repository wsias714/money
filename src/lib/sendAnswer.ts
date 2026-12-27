/* A note with photos and a tax document are sent while their form is open; every other edit goes through the outbox (outboxStore.ts). */
import { describeError, dropboxRemote, isAuthError, isScopeError } from "./dropbox.ts";
import { sendNoteToInbox, sendTaxDocToInbox } from "./inbox.ts";
import type { Payload } from "./inbox.ts";

/** A note and its photos. Same messages as the outbox. */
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

/** A tax document and its request. Same messages as the outbox. */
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
