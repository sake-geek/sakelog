import { el, escapeHtml, formatDate } from "../helpers.js";
import { store } from "../store.js";
import { subscribeAllAccessRequests, setAccessRequestStatus } from "../dataStore.js";
import { pop } from "../router.js";
import { confirmDialog } from "../modals.js";
import { signOutUser } from "../auth.js";

/**
 * アカウント画面。
 * - 全員: ログアウト
 * - 管理者のみ: 利用者管理(承認済みユーザーの一覧と利用停止)
 * 利用停止は申請の状態を「却下(denied)」にするだけで、その人の記録は削除しない。
 * (Firestoreのルールにより、管理者以外は利用者一覧の取得・変更ができない)
 */
export function AccountScreen() {
  let unsub = null;

  return {
    render() {
      const screen = el(`
        <div class="screen">
          <div class="topbar">
            <button class="icon-btn" data-action="back">←</button>
            <h1>アカウント</h1>
          </div>
          <div class="content">
            <div style="padding: 16px;">
              <button class="google-btn" data-action="signout"><span>ログアウトする</span></button>
            </div>
            <div id="user-admin"></div>
          </div>
        </div>
      `);

      screen.querySelector('[data-action="back"]').addEventListener("click", () => {
        if (unsub) unsub();
        pop();
      });

      screen.querySelector('[data-action="signout"]').addEventListener("click", async () => {
        const ok = await confirmDialog({ title: "ログアウト", message: "ログアウトしますか?", confirmLabel: "ログアウト", destructive: true });
        if (!ok) return;
        if (unsub) unsub();
        await signOutUser();
      });

      if (!store.isAdmin) return screen;

      const area = screen.querySelector("#user-admin");
      let approved = [];

      function paint() {
        area.innerHTML = "";
        area.appendChild(el(`<div class="section-label">利用者管理(承認済み ${approved.length}人)</div>`));
        if (approved.length === 0) {
          area.appendChild(el(`<div class="empty-state">承認済みの利用者はいません。</div>`));
          return;
        }
        approved.forEach((r) => area.appendChild(userRow(r)));
      }

      function userRow(r) {
        const row = el(`
          <div class="record-row" style="cursor:default;">
            <div class="thumb-placeholder">👤</div>
            <div class="info">
              <div class="brand">${escapeHtml(r.displayName || "(名前未取得)")}</div>
              <div class="subtitle">${escapeHtml(r.email || "")} ・ 承認日 ${formatDate(r.respondedAt?.toMillis ? r.respondedAt.toMillis() : r.respondedAt) || "-"}</div>
            </div>
          </div>
        `);
        const actions = el(`<div style="display:flex; gap:8px; padding: 0 12px 8px;"></div>`);
        const stopBtn = el(`<button class="primary-btn" style="width:auto; padding:8px 16px; font-size:13px; background:var(--danger);">利用を停止</button>`);
        stopBtn.addEventListener("click", async () => {
          const ok = await confirmDialog({
            title: "利用停止の確認",
            message: `${r.email || "このアカウント"} の利用を停止しますか?記録は削除されず、再度承認すると元どおり使えます。`,
            confirmLabel: "停止する",
            destructive: true,
          });
          if (!ok) return;
          try {
            await setAccessRequestStatus(r.id, "denied");
          } catch (err) {
            alert("利用停止に失敗しました: " + (err?.message || err));
          }
        });
        actions.appendChild(stopBtn);
        const wrap = el(`<div></div>`);
        wrap.appendChild(row);
        wrap.appendChild(actions);
        return wrap;
      }

      unsub = subscribeAllAccessRequests((list) => {
        approved = list.filter((r) => r.status === "approved");
        paint();
      });

      paint();
      return screen;
    },
  };
}
