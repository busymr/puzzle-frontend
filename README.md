# 🧩 拼图游戏 - 前端 (纯静态)

## 背景

为了让孩子可以拼图自由,开发了这套系统 — 随拍、随玩。把生活中任何一张照片上传成关卡,随时开拼。

## 场景

| 首页 · 系统关卡 | 上传关卡 | 游戏进行中 |
|---|---|---|
| ![首页](img/home.png) | ![上传](img/upload.png) | ![游戏中](img/playing.png) |

## 安装

```bash
git clone <your-repo-url> puzzle-frontend
cd puzzle-frontend
```

纯静态资源(HTML/CSS/JS),**无需 npm、无需构建**,任意静态服务器即可托管。

## 部署

前端是纯静态资源,部署到 nginx 即可。后端 API 另行部署(见 `puzzle-backend` 仓库)。

```bash
# 1. 切换生产配置(同源相对路径)
cp js/config.prod.js.example js/config.js

# 2. 部署到 nginx 目录
rsync -av --delete ./ /var/www/puzzle-frontend/
```

nginx 反代后端 API + 上传图片:

```nginx
server {
    listen 443 ssl http2;
    server_name xx.xxxxx.com;
    root /var/www/puzzle-frontend;
    index index.html;
    client_max_body_size 10M;

    location /api/ {
        proxy_pass http://127.0.0.1:5000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /uploads/ {
        proxy_pass http://127.0.0.1:5000;
        proxy_set_header Host $host;
        expires 7d;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

## 启动

### 本地开发

```bash
# 后端(另一个终端,见 puzzle-backend 仓库)
cd ../puzzle-backend && python app.py        # http://localhost:5000

# 前端
python -m http.server 8080                  # http://localhost:8080
```

浏览器打开 `http://localhost:8080`。

### 环境切换

前端只用一处配置 [js/config.js](js/config.js):

```js
window.API_BASE = 'http://localhost:5000';  // 开发(默认)
window.API_BASE = '';                        // 生产(同源相对路径)
```

## 目录结构

```
puzzle-frontend/
├── index.html         # 首页(系统关卡列表 + 房间码入口)
├── login.html         # 登录
├── register.html      # 注册(邮箱 + 验证码)
├── dashboard.html     # 我的关卡 / 创建关卡
├── play.html          # 拼图游戏页
├── css/               # 样式
├── js/                # config.js / api.js / common.js / game.js
├── img/               # 关卡图 + 场景截图
└── audio/             # 拼图音效
```
