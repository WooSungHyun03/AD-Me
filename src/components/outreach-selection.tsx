"use client";
import { createContext, useContext } from "react";
import type { Recipient } from "./outreach-composer";

export type OutreachSelection = { has: (key: string) => boolean; toggle: (recipient: Recipient) => void };
export const OutreachSelectionContext = createContext<OutreachSelection | null>(null);

/** Checkbox that adds an AI-recommended item to the page's bulk-send list; renders nothing outside such a page. */
export function PickBox({ recipient, className = "bo-pick" }: { recipient: Recipient; className?: string }) {
  const selection = useContext(OutreachSelectionContext);
  if (!selection) return null;
  return (
    <label className={className}>
      <input type="checkbox" checked={selection.has(recipient.key)} disabled={Boolean(recipient.blocked) && !selection.has(recipient.key)} onChange={() => selection.toggle(recipient)} aria-label={`${recipient.name} 일괄 발송에 담기`} />
      <span>{recipient.blocked ?? "일괄 발송에 담기"}</span>
    </label>
  );
}
