import type { Metadata } from "next";
import "./collab.css";
import { CreatorCollabExperience } from "./experience";
export const metadata: Metadata = { title: "나와 잘 맞는 크리에이터 · AD Me", robots: { index: false, follow: false } };
export default function CreatorCollabPage() { return <CreatorCollabExperience />; }
