/* ============================================================
 *  js/api.js  - 统一封装后端 API 调用
 * ============================================================
 *
 *  用法:
 *    const data = await API.login('alice', 'pw123456');
 *    if (!data.ok) alert(data.error);
 *
 *  配置(由 js/config.js 在加载本文件前设置):
 *    window.API_BASE  默认 '' (同源,适合生产部署在 nginx 后)
 *    开发环境在 js/config.js 中设为 'http://localhost:5000'
 * ============================================================ */

(function (global) {
    'use strict';

    const API_BASE = global.API_BASE || '';

    /**
     * 统一 fetch 封装:自动带 cookie,自动 JSON 解析,自动错误处理
     */
    async function request(path, options) {
        options = options || {};
        const url = API_BASE + path;
        const headers = Object.assign({}, options.headers || {});

        if (options.json !== undefined) {
            headers['Content-Type'] = 'application/json';
            options.body = JSON.stringify(options.json);
        }

        try {
            const resp = await fetch(url, {
                method: options.method || 'GET',
                headers: headers,
                body: options.body,
                credentials: 'include',  // 带 cookie,这样 Flask-Login session 才生效
            });
            let data;
            try {
                data = await resp.json();
            } catch (e) {
                data = { ok: false, error: '服务器返回非 JSON' };
            }
            if (!resp.ok && data.ok === undefined) {
                data.ok = false;
                data.error = data.error || ('HTTP ' + resp.status);
            }
            return data;
        } catch (e) {
            return { ok: false, error: '网络错误: ' + e.message };
        }
    }

    const API = {
        BASE: API_BASE,

        // -------- 用户相关 --------
        me: function () {
            return request('/api/me');
        },
        login: function (username, password) {
            return request('/api/login', { method: 'POST', json: { username, password } });
        },
        logout: function () {
            return request('/api/logout', { method: 'POST' });
        },
        sendCode: function (email) {
            return request('/api/register/send-code', { method: 'POST', json: { email } });
        },
        register: function (email, code, username, password, password2) {
            return request('/api/register/verify', {
                method: 'POST',
                json: { email, code, username, password, password2 },
            });
        },

        // -------- 关卡相关 --------
        listLevels: function (params) {
            const qs = params ? '?' + new URLSearchParams(params).toString() : '';
            return request('/api/levels' + qs);
        },
        getLevelByCode: function (code) {
            return request('/api/levels/by-code/' + encodeURIComponent(code));
        },
        createLevel: function (formData) {
            // formData 是 FormData 对象(含 image 文件)
            return request('/api/levels', { method: 'POST', body: formData });
        },
        deleteLevel: function (id) {
            return request('/api/levels/' + id, { method: 'DELETE' });
        },

        // -------- 工具 --------
        uploadsUrl: function (filename) {
            return API_BASE + '/uploads/' + filename;
        },

        /**
         * 把后端返回的相对路径(/uploads/abc.png)解析为可访问的 URL。
         * - 开发:API_BASE='http://localhost:5000' → 'http://localhost:5000/uploads/abc.png'
         * - 生产:API_BASE=''(同源) → '/uploads/abc.png'(浏览器自动用当前 origin)
         * - 已是绝对 URL 则原样返回
         */
        absUrl: function (path) {
            if (!path) return '';
            if (/^https?:\/\//.test(path)) return path;
            return API_BASE + path;
        },
    };

    global.API = API;
})(window);
