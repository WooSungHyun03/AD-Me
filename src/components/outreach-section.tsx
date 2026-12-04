"use client";
import { useCallback, useMemo, useState } from "react";
import { MAX_RECIPIENTS, OutreachComposer, type Recipient } from "./outreach-composer";
import { OutreachSelectionContext } from "./outreach-selection";

/** Wraps AI result sections: PickBox checkboxes inside add to one list, and the composer below sends to it. */
export function OutreachSection({ children, channelUrl = "" }: { children: React.ReactNode; channelUrl?: string }) {
  const [picked, setPicked] = useState<Map<string, Recipient>>(new Map());
  const selection = useMemo(() => ({
    has: (key: string) => picked.has(key),
    toggle: (r: Recipient) => setPicked((cur) => { const n = new Map(cur); if (n.has(r.key)) n.delete(r.key); else if (n.size < MAX_RECIPIENTS) n.set(r.key, r); return n; }),
  }), [picked]);
  const remove = useCallback((key: string) => setPicked((cur) => { const n = new Map(cur); n.delete(key); return n; }), []);
  return (
    <OutreachSelectionContext.Provider value={selection}>
      {children}
      {picked.size > 0 && <OutreachComposer recipients={[...picked.values()]} defaultChannelUrl={channelUrl} autoDraft onRemove={remove} />}
    </OutreachSelectionContext.Provider>
  );
}
