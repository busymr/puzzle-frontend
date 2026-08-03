# 拼图游戏 - 前端 (纯静态)

HTML5 Canvas 拼图游戏,纯静态前端,通过 `fetch` 调后端 API。

## 项目结构

```
puzzle-frontend/
├── index.html         # 首页(系统关卡列表 + 房间码入口)
├── login.html         # 登录
├── register.html      # 注册(两步:邮箱 + 验证码)
├── dashboard.html     # 我的关卡 / 创建关卡
├── play.html          # 拼图游戏页
├── css/
│   ├── common.css     # 通用样式
│   ├── index.css      # 拼图页样式
│   └── rem.css        # rem 自适应布局
├── js/
│   ├── config.js      # ★ 环境配置(API_BASE,见下)
│   ├── api.js         # 统一 fetch 封装(依赖 config.js)
│   ├── common.js      # renderNav / flashMsg 工具
│   ├── game.js        # 拼图核心(canvas + 触摸/拖拽)
│   ├── index.js       # 老版拼图引擎(已废弃,仅保留)
│   └── zepto.js       # 移动端 JS 库
├── img/
│   ├── logo.png
│   └── game/1.png, 2.png, 3.png   # 老版内嵌关卡图
└── audio/             # 拼图音效
```

## 环境切换 (config.js)

前端只有一处环境配置:`js/config.js`

```js
// 开发环境(默认提交版本)
window.API_BASE = 'http://localhost:5000';

// 生产环境(部署前改)
window.API_BASE = '';   // 空字符串 = 同源相对路径
```

部署到生产前:
```bash
cp js/config.prod.js.example js/config.js
# 然后把前端目录整个 rsync 到 nginx 服务器
```

## 本地开发

需要后端在 `localhost:5000` 跑(参见 `../puzzle-backend` 仓库的 README)。

任选一种静态服务器:

```bash
# Python 自带
python -m http.server 8080

# 或 node
npx http-server -p 8080

# 或直接用后端的 serve.py(自动起前后端)
cd ../puzzle-backend && python serve.py
```

浏览器打开 `http://localhost:8080`。

> **注意**: 不要直接 `file://` 打开 HTML — fetch 会受 CORS 限制。

## 生产部署

### nginx 配置

```nginx
server {
    listen 443 ssl http2;
    server_name h5.threeperson.com;

    root /var/www/puzzle-frontend;
    index index.html;
    client_max_body_size 10M;

    # 后端 API 反代
    location /api/ {
        proxy_pass http://127.0.0.1:5000/api/;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # 上传图片反代
    location /uploads/ {
        proxy_pass http://127.0.0.1:5000/uploads/;
        proxy_set_header Host $host;
    }

    # 静态文件 + SPA fallback
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

部署步骤:

```bash
# 1. 切换到生产配置
cp js/config.prod.js.example js/config.js

# 2. 上传到服务器
rsync -av --delete puzzle-frontend/ /var/www/puzzle-frontend/
```

## 浏览器兼容性

- Chrome / Safari / Firefox / Edge 现代版本
- 移动端: iOS Safari, Android Chrome
- 使用了 Canvas、Fetch、ES2017 语法(无构建步骤,直接运行)

## 可清理的旧文件(可选)

- `gulpfile.js` — 老版 gulp 构建脚本,已不再需要(前端无构建步骤)
- `instance/` — 空目录残留,Flask 时代遗物
- `js/index.js` — 旧版拼图引擎,被 `js/game.js` 取代,未在 HTML 引用

可手动删除:`rm gulpfile.js && rm -rf instance/ && rm js/index.js`