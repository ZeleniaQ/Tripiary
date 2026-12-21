import { useState } from "react";
import {
  startRegistration,
  startAuthentication,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/browser";
import { KeyRound, LogOut } from "lucide-react";
import { api, type User } from "./client";
import { validLogin } from "./rules";

type Props = {
  user: User | null | undefined;
  change: (next: User | null) => void;
  t: (zh: string, en: string) => string;
};
export function CloudAccount({ user, change, t }: Props) {
  const [busy, setBusy] = useState(false),
    [message, warn] = useState(""),
    [login, type] = useState(""),
    [name, rename] = useState(user?.name || "");
  async function submit(mode: "login" | "register" | "logout" | "profile") {
    if (busy) return;
    if (mode === "register" && !validLogin(login))
      return warn(
        t(
          "用户名限 1–20 个字符，不能含空格",
          "Choose 1–20 characters without spaces.",
        ),
      );
    setBusy(true);
    warn("");
    try {
      if (mode === "profile" || mode === "logout") {
        change(await api<User | null>(mode, { id: user?.id, name }));
        if (mode === "profile") warn(t("昵称已更新", "Name updated"));
      } else {
        if (!window.PublicKeyCredential)
          return warn(
            t(
              "请使用支持通行密钥的浏览器。",
              "Passkeys are unavailable in this browser.",
            ),
          );
        const { ticket, options } = await api<{
          ticket: string;
          options:
            | PublicKeyCredentialCreationOptionsJSON
            | PublicKeyCredentialRequestOptionsJSON;
        }>("begin", { mode, login });
        const response =
          mode === "register"
            ? await startRegistration({
                optionsJSON: options as PublicKeyCredentialCreationOptionsJSON,
              })
            : await startAuthentication({
                optionsJSON: options as PublicKeyCredentialRequestOptionsJSON,
              });
        change(await api<User>("finish", { ticket, response }));
      }
    } catch (e) {
      const code = (e as Error).message;
      warn(
        code === "409"
          ? t("用户名已被使用", "That name is taken.")
          : code === "429"
            ? t("操作频繁，请稍后重试", "Please try again in a minute.")
            : mode === "profile" || mode === "logout"
              ? t("会话可能已过期，请刷新", "Reload to check your session.")
              : t(
                  "未完成验证。请确认通行密钥可用，或重新尝试。",
                  "Verification incomplete. Check your passkey and try again.",
                ),
      );
    } finally {
      setBusy(false);
    }
  }
  if (user === undefined)
    return (
      <p>
        {t(
          "暂时无法连接云端账号，请刷新重试。",
          "Account service unavailable. Please reload.",
        )}
      </p>
    );
  return (
    <div className="account">
      {user ? (
        <>
          <h3>
            {user.name} <small>@{user.login}</small>
          </h3>
          <p>
            {t(
              "足迹和文字游记保存在云端。换设备后用同一把通行密钥登录，刷新即可读取最新记录。",
              "Visits and notes are saved online. Use the same passkey on another device and reload for the latest entries.",
            )}
          </p>
          <label>
            {t("昵称", "Display name")}
            <input
              maxLength={32}
              value={name}
              onChange={(e) => rename(e.target.value)}
            />
          </label>
          <button
            disabled={busy || !name.trim()}
            className="primary"
            onClick={() => submit("profile")}
          >
            {t("保存昵称", "Save name")}
          </button>
          <button
            disabled={busy}
            className="row"
            onClick={() => submit("logout")}
          >
            <LogOut />
            {t("退出登录", "Sign out")}
          </button>
        </>
      ) : (
        <>
          <p>
            {t(
              "云端账号与本机账号分开。登录后本次访客记录将消失。",
              "Cloud accounts are separate from local ones. Signing in clears temporary visits.",
            )}
          </p>
          <button
            disabled={busy}
            className="primary"
            onClick={() => submit("login")}
          >
            <KeyRound />
            {t("使用通行密钥登录", "Sign in with a passkey")}
          </button>
          <h3>{t("首次使用？", "New here?")}</h3>
          <label>
            {t("用户名", "Username")}
            <input
              name="login"
              autoComplete="username"
              value={login}
              onChange={(e) => type(e.target.value)}
              placeholder={t("1–20 个字符", "1–20 characters")}
            />
          </label>
          <small>
            {t(
              "请将通行密钥保存在可同步的密码管理器中。丢失后暂时无法找回账号。",
              "Save the passkey in a synced password manager. Account recovery is not available.",
            )}
          </small>
          <button
            className="primary"
            disabled={busy}
            onClick={() => submit("register")}
          >
            {t("创建云端账号", "Create cloud account")}
          </button>
        </>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
