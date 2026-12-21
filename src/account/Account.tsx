import { validLogin, validPassword } from "./rules";
import { useState } from "react";
import { LogOut, UserRound, KeyRound } from "lucide-react";
import { api, type User } from "./client";
export function Account({
  user,
  change,
  t,
}: {
  user: User | null | undefined;
  change: (u: User | null) => void;
  t: (a: string, b: string) => string;
}) {
  const [mode, set] = useState(user ? "home" : "login"),
    [error, warn] = useState(""),
    [waiting, wait] = useState(false);
  const registering = mode === "register",
    profile = mode === "profile",
    password = mode === "password";
  const go = (s: string) => {
    warn("");
    set(s);
  };
  async function submit(method: string, data: object) {
    wait(true);
    warn("");
    try {
      const result = await api<User | null>(method, { ...data, id: user?.id });
      change(result);
      go(result ? "home" : "login");
    } catch (e) {
      const code = (e as Error).message;
      warn(
        code === "409"
          ? t("用户名已被使用或账号已变更", "Username taken or account changed")
          : code === "429"
            ? t("请稍后重试", "Try again in a minute")
            : code === "401"
              ? t(
                  "账号或密码不正确，请重试",
                  "Check your username and password",
                )
              : t(
                  "操作失败，请检查输入和本机服务",
                  "Check your details and local server",
                ),
      );
    } finally {
      wait(false);
    }
  }
  if (user === undefined)
    return (
      <p>
        {t(
          "当前为访客模式。请运行 npm run dev 启用本机账号。",
          "Guest mode. Run npm run dev to enable local accounts.",
        )}
      </p>
    );
  return (
    <div className="account">
      {user && (
        <>
          <h3>
            {user.name} <small>@{user.login}</small>
          </h3>
          <p>
            {t(
              "足迹、游记和照片保存在运行 Tripiary 的电脑上。",
              "Your visits, notes and photos live on the computer running Tripiary.",
            )}
          </p>
        </>
      )}
      {!user && (
        <p>
          {t(
            "登录将结束访客体验，临时记录不会转入账号。",
            "Signing in ends the guest session. Temporary visits will not transfer.",
          )}
        </p>
      )}
      {mode === "home" ? (
        <>
          <button className="row" onClick={() => go("profile")}>
            <UserRound />
            {t("修改昵称", "Edit display name")}
          </button>
          <button className="row" onClick={() => go("password")}>
            <KeyRound />
            {t("修改密码", "Change password")}
          </button>
          <button
            className="row"
            disabled={waiting}
            onClick={() => submit("logout", {})}
          >
            <LogOut />
            {t("退出登录", "Sign out")}
          </button>
        </>
      ) : (
        <form
          key={mode}
          onSubmit={(e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.currentTarget));
            if (
              (registering || password) &&
              data.confirm !== (password ? data.newPassword : data.password)
            )
              return warn(t("两次密码不一致", "Passwords do not match"));
            if (registering && !validLogin(String(data.login)))
              return warn(
                t(
                  "用户名限 1–20 个字符，不能含空格",
                  "Use 1–20 characters without spaces",
                ),
              );
            if (
              (registering || password) &&
              !validPassword(
                String(password ? data.newPassword : data.password),
              )
            )
              return warn(
                t(
                  "密码请填写 6–30 个字符",
                  "Use 6–30 characters for your password",
                ),
              );
            delete data.confirm;
            submit(mode, data);
          }}
        >
          {!user && (
            <label>
              {t("用户名", "Username")}
              <input
                name="login"
                autoComplete="username"
                required
                placeholder={t(
                  "最多 20 个字符，可含特殊符号",
                  "1–20 characters, symbols allowed",
                )}
              />
            </label>
          )}
          {profile ? (
            <label>
              {t("昵称", "Display name")}
              <input
                name="name"
                required
                maxLength={32}
                defaultValue={user?.name}
              />
            </label>
          ) : (
            <label>
              {password
                ? t("原密码", "Current password")
                : t("密码", "Password")}
              <input
                name="password"
                type="password"
                autoComplete={registering ? "new-password" : "current-password"}

                required
                placeholder={t("6–30 个字符", "6–30 characters")}
              />
            </label>
          )}
          {password && (
            <label>
              {t("新密码", "New password")}
              <input
                type="password"
                name="newPassword"
                autoComplete="new-password"

                required
              />
            </label>
          )}
          {(registering || password) && (
            <>
              <label>
                {t("确认密码", "Confirm password")}
                <input
                  type="password"
                  name="confirm"
                  autoComplete="new-password"
                  required
                />
              </label>
              <small>
                {t(
                  "暂不支持找回密码，请妥善保存。",
                  "Password recovery is not available yet.",
                )}
              </small>
            </>
          )}
          <button className="primary" disabled={waiting}>
            {user
              ? t("保存设置", "Save changes")
              : registering
                ? t("创建账号", "Create account")
                : t("登录", "Sign in")}
          </button>
          <button
            className="link"
            type="button"
            disabled={waiting}
            onClick={() =>
              go(user ? "home" : registering ? "login" : "register")
            }
          >
            {user
              ? t("取消", "Cancel")
              : registering
                ? t("已有账号？登录", "Sign in instead")
                : t("注册本机账号", "Create a local account")}
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
