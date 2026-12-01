"use client";
// Contract shared by campaign, collab and creator pages. The implementation
// belongs to the direct chat feature; this placeholder renders nothing yet.
export type ChatContext = "campaign" | "collab" | "creator";
export function StartChatButton(_props: {
  context: ChatContext;
  target: string;
  label?: string;
}) {
  return null;
}
