"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
export function SettingsLegacyHash() { const router = useRouter(); useEffect(() => { const route: Record<string,string> = {"#account-basics":"/settings/account","#public-profile":"/settings/creator","#account-preferences":"/settings/notifications","#account-security":"/settings/security","#account-email":"/settings/security","#privacy":"/settings/privacy","#account-deletion":"/settings/privacy","#blocks":"/settings/privacy"}; const target = route[window.location.hash]; if (target) router.replace(target); },[router]); return null; }
