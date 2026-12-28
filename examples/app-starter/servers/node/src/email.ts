import type { CustdClient } from "@haakco/custd-sdk";

export type Email = { sourceKey: string; eventKey: string; recipientEmail: string; title: string; body: string };

/** Emails someone through Custd. It needs no template: Custd sends the title and body. */
export async function sendEmail(client: CustdClient, email: Email) {
  const sent = await client.app.inbox.notify({
    ...email,
    // The address may belong to someone without an account, so it stands in for the person.
    recipientSubject: email.recipientEmail,
    preferredChannels: ["email"],
  });
  if (sent.chosenChannel !== "email") throw new Error(`the email was not sent: ${sent.status}`);
  return sent;
}
