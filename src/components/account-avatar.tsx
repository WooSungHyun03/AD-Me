"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { UserRound } from "lucide-react";
import { ImageUpload } from "./image-upload";
export function AccountAvatar({ initial }: { initial: string | null }) {
  const [id, setId] = useState(initial),
    [error, setError] = useState(""),
    [pending, setPending] = useState(false);
  const router = useRouter();
  return (
    <div className="account-avatar">
      <div className="account-avatar-preview">
        {id ? (
          <Image
            unoptimized
            src={"/api/images/" + id}
            width={88}
            height={88}
            alt="내 프로필 이미지"
          />
        ) : (
          <UserRound size={36} aria-label="기본 프로필 이미지" />
        )}
      </div>
      <div>
        <ImageUpload
          purpose="profile_avatar"
          onUploaded={(next) => {
            setId(next);
            router.refresh();
          }}
        />
        {id && (
          <button
            type="button"
            className="button ghost small"
            disabled={pending}
            onClick={async () => {
              setPending(true);
              setError("");
              try {
                const r = await fetch("/api/account/avatar", {
                  method: "DELETE",
                });
                if (!r.ok) throw Error("이미지를 해제하지 못했습니다");
                setId(null);
                router.refresh();
              } catch {
                setError("이미지를 해제하지 못했습니다. 다시 시도해주세요.");
              } finally {
                setPending(false);
              }
            }}
          >
            기본 이미지로 변경
          </button>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </div>
  );
}
