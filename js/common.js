/* ============================================================
 *  src/js/common.js  - 前端公共脚本(nav 渲染 + flash 工具)
 * ============================================================ */

(function (global) {
    'use strict';

    /**
     * 渲染顶部导航栏
     * 用法:renderNav('home' | 'login' | 'register' | 'dashboard' | 'play');
     */
    async function renderNav(active) {
        const navEl = document.getElementById('app-nav');
        if (!navEl) return;

        const me = await API.me();
        const user = me.ok ? me.data.user : null;

        let rightHtml = '';
        if (user) {
            const adminTag = user.is_admin ? '<span class="admin-tag">[管理员]</span>' : '';
            rightHtml = `
                <a href="dashboard.html"${active === 'dashboard' ? ' style="font-weight:bold;"' : ''}>我的关卡</a>
                ${adminTag}
                <span class="username">${user.username}</span>
                <button id="btn-logout">登出</button>
            `;
        } else {
            rightHtml = `
                <a href="login.html"${active === 'login' ? ' style="font-weight:bold;"' : ''}>登录</a>
                <a href="register.html"${active === 'register' ? ' style="font-weight:bold;"' : ''}>注册</a>
            `;
        }

        navEl.innerHTML = `
            <a href="index.html" class="logo">拼图游戏</a>
            <div class="nav-links">${rightHtml}</div>
        `;

        // 登出
        const logoutBtn = document.getElementById('btn-logout');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', async function () {
                await API.logout();
                window.location.href = 'index.html';
            });
        }
    }

    /**
     * 显示 flash 消息
     * @param {string} msg 消息内容
     * @param {'success'|'error'|'info'} type 类型
     * @param {number} [timeout=3000] 自动消失毫秒(0 = 不自动消失)
     */
    function flash(msg, type, timeout) {
        type = type || 'info';
        timeout = timeout === undefined ? 3000 : timeout;
        const el = document.getElementById('app-flash');
        if (!el) {
            alert(msg);
            return;
        }
        el.className = 'flash show ' + type;
        el.textContent = msg;
        if (timeout > 0) {
            setTimeout(function () { el.className = 'flash ' + type; }, timeout);
        }
    }

    global.renderNav = renderNav;
    global.flashMsg = flash;

    /**
     * 显示自定义弹窗(替代原生 alert/confirm)
     *
     * @param {object} opts
     * @param {string} [opts.title='提示']
     * @param {string} opts.message
     * @param {Array<{label:string, primary?:boolean}>} [opts.buttons] 默认 [{label:'确定', primary:true}]
     * @returns {Promise<number>} 点击按钮的索引(0-based);遮罩点击关闭返回 -1
     */
    function showModal(opts) {
        opts = opts || {};
        const title = opts.title || '提示';
        const message = opts.message || '';
        const buttons = opts.buttons || [{ label: '确定', primary: true }];

        return new Promise(function (resolve) {
            // 已存在则先清掉(防止叠加)
            const old = document.getElementById('app-modal');
            if (old) old.remove();

            const overlay = document.createElement('div');
            overlay.id = 'app-modal';
            overlay.style.cssText = [
                'position:fixed', 'inset:0', 'z-index:9999',
                'background:rgba(0,0,0,0.45)',
                'display:flex', 'align-items:center', 'justify-content:center',
                'padding:1rem'
            ].join(';');

            const dialog = document.createElement('div');
            dialog.style.cssText = [
                'background:#fff', 'border-radius:8px',
                'max-width:280px', 'width:100%',
                'box-shadow:0 8px 30px rgba(0,0,0,0.18)',
                'overflow:hidden', 'animation:modalPop .2s ease-out'
            ].join(';');

            dialog.innerHTML = `
                <div style="padding:0.75rem 1rem 0.4rem;font-weight:600;font-size:0.92rem;color:#c77b02;">${escapeHtml(title)}</div>
                <div style="padding:0.35rem 1rem 0.8rem;color:#555;line-height:1.5;word-break:break-word;font-size:0.85rem;">${escapeHtml(message)}</div>
                <div style="display:flex;gap:0.4rem;padding:0.55rem 1rem;background:#fafafa;border-top:1px solid #eee;justify-content:flex-end;">
                    ${buttons.map(function (b, i) {
                        const bg = b.primary ? '#c77b02' : '#fff';
                        const color = b.primary ? '#fff' : '#555';
                        const border = b.primary ? '#c77b02' : '#ccc';
                        return `<button data-idx="${i}" style="padding:0.3rem 0.9rem;border:1px solid ${border};border-radius:5px;background:${bg};color:${color};cursor:pointer;font-size:0.82rem;font-weight:${b.primary ? '600' : 'normal'};">${escapeHtml(b.label)}</button>`;
                    }).join('')}
                </div>
            `;

            overlay.appendChild(dialog);
            document.body.appendChild(overlay);

            // 注入一次性动画 keyframes
            if (!document.getElementById('app-modal-style')) {
                const style = document.createElement('style');
                style.id = 'app-modal-style';
                style.textContent = '@keyframes modalPop{from{transform:scale(0.92);opacity:0}to{transform:scale(1);opacity:1}}';
                document.head.appendChild(style);
            }

            function close(idx) {
                overlay.remove();
                resolve(idx);
            }

            // 按钮点击
            dialog.querySelectorAll('button[data-idx]').forEach(function (btn) {
                btn.addEventListener('click', function () {
                    close(parseInt(btn.getAttribute('data-idx'), 10));
                });
                // hover 效果
                btn.addEventListener('mouseenter', function () { btn.style.opacity = '0.85'; });
                btn.addEventListener('mouseleave', function () { btn.style.opacity = '1'; });
            });

            // 点遮罩关闭(返回 -1)
            overlay.addEventListener('click', function (e) {
                if (e.target === overlay) close(-1);
            });

            // ESC 关闭
            function onKey(e) {
                if (e.key === 'Escape') {
                    document.removeEventListener('keydown', onKey);
                    close(-1);
                }
            }
            document.addEventListener('keydown', onKey);
        });
    }

    /**
     * 简易 alert 替代:showAlert('提示语') → 显示单按钮弹窗,返回 Promise
     */
    function showAlert(message, title) {
        return showModal({ title: title || '提示', message: message });
    }

    /**
     * 简易 confirm 替代:showConfirm('是否?') → 用户点"确定"返回 true,否则 false
     * buttons[0]=取消, buttons[1]=确定
     */
    function showConfirm(message, title) {
        return showModal({
            title: title || '确认',
            message: message,
            buttons: [{ label: '取消' }, { label: '确定', primary: true }]
        }).then(function (idx) { return idx === 1; });
    }

    function escapeHtml(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    global.showModal = showModal;
    global.showAlert = showAlert;
    global.showConfirm = showConfirm;
})(window);
