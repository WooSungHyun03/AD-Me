import { test, expect } from "@playwright/test";
import sharp from "sharp";
import {
  localAccount,
  localSession,
  installSession,
} from "../support/local-session";
import { sql } from "../support/local-qa.mjs";

for (const role of ["brand", "creator"] as const)
  test(
    role +
      " changes and removes a private profile image with persistent owner-only access",
    async ({ page, baseURL, browser }, info) => {
      const a = await localAccount(role, "avatar-ui");
      let fileId: string | undefined;
      try {
        await installSession(page, baseURL!, await localSession(a));
        await page.goto("/settings/account");
        const buffer = await sharp({
          create: {
            width: 160,
            height: 100,
            channels: 3,
            background: "#7846db",
          },
        })
          .jpeg()
          .withMetadata({ density: 300 })
          .toBuffer();
        await expect(page.getByLabel("프로필 이미지 파일", {exact:true})).toBeEnabled();
        await page
          .getByLabel("프로필 이미지 파일", { exact: true })
          .setInputFiles({
            name: "avatar.jpg",
            mimeType: "image/jpeg",
            buffer,
          });
        const stored = page.waitForResponse(
          (r) =>
            r.url().includes("/api/images?") && r.request().method() === "POST",
        );
        await page
          .getByRole("button", { name: "프로필 이미지 변경", exact: true })
          .click();
        const response = await stored;
        expect(response.status()).toBe(200);
        fileId = (await response.json()).id;
        await expect(
          page.getByRole("img", { name: "내 프로필 이미지", exact: true }),
        ).toHaveAttribute("src", "/api/images/" + fileId);
        await page.reload();
        await expect(
          page.getByRole("img", { name: "내 프로필 이미지", exact: true }),
        ).toBeVisible();
        expect((await page.request.get("/api/images/" + fileId)).status()).toBe(
          200,
        );
        const anonymous = await browser.newContext({
          baseURL,
          ignoreHTTPSErrors: true,
        });
        try {
          expect(
            (await anonymous.request.get("/api/images/" + fileId)).status(),
          ).toBe(401);
        } finally {
          await anonymous.close();
        }
        await page.screenshot({
          path:
            "output/reconstruction-20261130/after-avatar-" +
            role +
            "-" +
            info.project.name +
            ".png",
          fullPage: true,
        });
        await page
          .getByRole("button", { name: "기본 이미지로 변경", exact: true })
          .click();
        await expect(
          page.getByRole("img", { name: "내 프로필 이미지", exact: true }),
        ).toHaveCount(0);
        await page.reload();
        await expect(
          page.getByRole("img", { name: "내 프로필 이미지", exact: true }),
        ).toHaveCount(0);
      } finally {
        if (fileId) {
          await a.admin.storage
            .from("adme-private-images")
            .remove([a.id + "/" + fileId + ".png"]);
          sql(
            `delete from adme_upload.account_avatars where owner_id='${a.id}';delete from adme_upload.files where owner_id='${a.id}';`,
          );
        }
        await a.admin.auth.admin.deleteUser(a.id);
      }
    },
  );
