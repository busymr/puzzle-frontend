document.oncontextmenu = function (e) {
    //或者return false;
    e.preventDefault();
};
window.addEventListener('DOMContentLoaded', async function () {
    var canvas = document.getElementById('canvas');
    var ctx = canvas.getContext('2d');
    var gameBox = document.getElementById('gameBox');
    var lis = Array.prototype.slice.call(gameBox.querySelectorAll('li'));
    var image = new Image();
    // 跨域加载图片时需要 CORS,否则 canvas.toDataURL() 会被浏览器拒绝(security error)
    image.crossOrigin = 'anonymous';
    var oriArr = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    var imgArr = [1, 2, 3, 4, 5, 6, 7, 8, 9];

    // 音效对象
    var audioRight = new Audio('./audio/right.mp3');
    var audioWarn = new Audio('./audio/warn.mp3');
    var audioFailure = new Audio('./audio/failure.mp3');
    var audioSuccess = new Audio('./audio/success.mp3');

    // 探测单个图片是否存在(用 HEAD 请求,不下载文件体)
    async function probeImage(url) {
        try {
            var res = await fetch(url, { method: 'HEAD' });
            return res.ok;
        } catch (e) {
            return false;
        }
    }

    // 解析 nginx autoindex 返回的 HTML,提取所有图片文件名
    // <a href="1.png">1.png</a> ...
    function parseAutoindexHTML(html) {
        var re = /<a\s+href="([^"]+\.(?:jpg|jpeg|png|JPG|JPEG|PNG))"[^>]*>/gi;
        var files = [];
        var seen = {};
        var m;
        while ((m = re.exec(html)) !== null) {
            var name = decodeURIComponent(m[1].split('?')[0].split('/').pop());
            if (!seen[name]) { seen[name] = true; files.push(name); }
        }
        return files;
    }

    // 从文件名列表里挑出命名形如 N.ext 的图,按 N 升序返回图片路径
    // 例: ['1.png','2.png','3.jpg'] + basePath='./img/game' → ['./img/game/1.png','./img/game/2.png','./img/game/3.jpg']
    function pickNumericImages(files, basePath) {
        var re = /^(\d+)\.(jpg|jpeg|png)$/i;
        var pairs = [];
        for (var i = 0; i < files.length; i++) {
            var m = files[i].match(re);
            if (m) pairs.push({ n: parseInt(m[1], 10), ext: m[2].toLowerCase() });
        }
        pairs.sort(function (a, b) { return a.n - b.n; });
        // 必须从 1 开始连续,断了就停
        var result = [];
        for (var k = 0; k < pairs.length; k++) {
            if (pairs[k].n !== k + 1) break;
            result.push(basePath + '/' + pairs[k].n + '.' + pairs[k].ext);
        }
        return result;
    }

    // 自动发现关卡(0 探测):
    // 1. 优先 fetch 目录本身,让 nginx autoindex(或类似机制)返回目录列表
    // 2. 失败再 fallback 到 HEAD 探测
    async function discoverLevels(basePath) {
        var baseTimes = ['60.00', '40.00', '30.00', '20.00'];

        // 方案 1:读目录(需要服务器支持 autoindex,典型是 nginx `location { autoindex on; }`)
        try {
            var dirRes = await fetch(basePath + '/');
            if (dirRes.ok) {
                var ct = dirRes.headers.get('content-type') || '';
                if (ct.indexOf('html') !== -1) {
                    var html = await dirRes.text();
                    var files = parseAutoindexHTML(html);
                    if (files.length > 0) {
                        var images = pickNumericImages(files, basePath);
                        if (images.length > 0) {
                            return images.map(function (img, idx) {
                                return {
                                    time: idx < baseTimes.length ? baseTimes[idx] : '20.00',
                                    image: img
                                };
                            });
                        }
                    }
                }
            }
        } catch (e) { /* 服务器没开 autoindex,继续 fallback */ }

        // 方案 2:Fallback —— HEAD 探测(在 server 不支持列目录时启用,会产生少量 404)
        // 只探测 .png,要求 img/game/ 下图片统一用 png 扩展名,4.* 仅有 1 个 404
        var exts = ['png'];
        var MAX_LEVELS = 99;
        var levels = [];
        for (var i = 1; i <= MAX_LEVELS; i++) {
            var foundExt = null;
            for (var k = 0; k < exts.length; k++) {
                if (await probeImage(basePath + '/' + i + '.' + exts[k])) {
                    foundExt = exts[k];
                    break;
                }
            }
            if (!foundExt) break;
            levels.push({
                time: (i - 1) < baseTimes.length ? baseTimes[i - 1] : '20.00',
                image: basePath + '/' + i + '.' + foundExt
            });
        }
        return levels;
    }

    // 防御性清理:移除 body 中所有遗留的拖拽影子(防止多指/异常情况下 dragShadow 残留导致视觉重叠)
    function cleanupAllDragShadows() {
        var shadows = document.querySelectorAll('img.drag-shadow');
        for (var i = 0; i < shadows.length; i++) {
            shadows[i].remove();
        }
    }

    var App = {
        timeHandle: null,
        isComplete: false,
        level: 0,
        levels: [], // 由 discoverLevels 自动注入
        bind: function () {
            // 拖动拼图块+拖影
            let dragIndex = null;
            let dragShadow = null;

            // 当前活动影子的兜底清理(关闭本次拖拽)
            function clearCurrentShadow() {
                if (dragShadow && dragShadow.parentNode) {
                    dragShadow.remove();
                }
                dragShadow = null;
            }

            lis.forEach(function (li, idx) {
                li.addEventListener('touchstart', function (e) {
                    // 防御:开始新一次触摸前,清理所有可能残留的 dragShadow(多指触摸/touchend 未触发等场景)
                    cleanupAllDragShadows();
                    clearCurrentShadow();

                    dragIndex = idx;
                    var img = li.querySelector('img');
                    if (img && img.src) {
                        var rect = img.getBoundingClientRect();
                        dragShadow = img.cloneNode(true);
                        dragShadow.className = 'drag-shadow'; // 加 class 标记,便于后续全局清理
                        dragShadow.style.position = 'fixed';
                        dragShadow.style.left = (e.touches[0].clientX - rect.width / 2) + 'px';
                        dragShadow.style.top = (e.touches[0].clientY - rect.height / 2) + 'px';
                        dragShadow.style.width = rect.width + 'px';
                        dragShadow.style.height = rect.height + 'px';
                        dragShadow.style.opacity = 0.7;
                        dragShadow.style.zIndex = 9999;
                        dragShadow.style.pointerEvents = 'none';
                        dragShadow.style.borderRadius = '8px';
                        dragShadow.style.boxShadow = '0 4px 12px rgba(0,0,0,0.2)';
                        document.body.appendChild(dragShadow);
                    }
                }, false);
            });

            gameBox.addEventListener('touchmove', function (e) {
                if (dragShadow) {
                    var touch = e.touches[0];
                    dragShadow.style.left = (touch.clientX - dragShadow.offsetWidth / 2) + 'px';
                    dragShadow.style.top = (touch.clientY - dragShadow.offsetHeight / 2) + 'px';
                }
                // 只在页面顶部且下拉时阻止默认，防止浏览器下拉刷新
                if (window.scrollY === 0 && e.touches && e.touches.length === 1) {
                    let moveY = e.touches[0].clientY;
                    if (typeof window._startY === 'number' && moveY - window._startY > 0) {
                        e.preventDefault();
                    }
                }
            }, { passive: false });

            lis.forEach(function (li, idx) {
                li.addEventListener('touchend', function (e) {
                    // 防御性清理:既清当前影子变量,也清所有遗留的 .drag-shadow(防止多指情况下拖影残留)
                    clearCurrentShadow();
                    cleanupAllDragShadows();

                    if (dragIndex === null) return;
                    if (!e.changedTouches) {
                        dragIndex = null;
                        return;
                    }
                    var touch = e.changedTouches[0];
                    var target = document.elementFromPoint(touch.clientX, touch.clientY);
                    var targetLi = target && target.closest('li');
                    if (targetLi && targetLi !== lis[dragIndex]) {
                        // 交换内容
                        var html1 = lis[dragIndex].innerHTML;
                        var html2 = targetLi.innerHTML;
                        lis[dragIndex].innerHTML = html2;
                        targetLi.innerHTML = html1;
                        // 判断本次交换是否让拼图块到达正确位置
                        var dragImg = lis[dragIndex].querySelector('img');
                        var targetImg = targetLi.querySelector('img');
                        var dragCorrect = dragImg.getAttribute('data-seq') == (dragIndex + 1);
                        var targetCorrect = targetImg.getAttribute('data-seq') == (lis.indexOf(targetLi) + 1);
                        if (dragCorrect || targetCorrect) {
                            audioRight.currentTime = 0;
                            audioRight.play();
                        }
                        App.check();
                    }
                    dragIndex = null;
                }, false);
            });

            // 开始/再来一次
            var startBtn = document.getElementById('start');
            if (startBtn) {
                startBtn.addEventListener('click', function () {
                    document.getElementById('reset').disabled = false;
                    if (startBtn.innerHTML !== '再来一次') {
                        App.randomImage(true);
                    } else {
                        App.randomImage();
                    }
                    App.resetData();
                    App.countdown();
                    document.getElementById('layer').style.display = 'none';
                });
            }
            // 重新开始
            var resetBtn = document.getElementById('reset');
            if (resetBtn) {
                resetBtn.addEventListener('click', function () {
                    App.resetData();
                    App.countdown();
                    App.randomImage(true);
                });
            }
        },
        countdown: function () {
            clearInterval(this.timeHandle);
            this.timeHandle = setInterval(function () {
                var timeEl = document.getElementById('timing');
                var time = parseFloat(timeEl.textContent);
                var currTime = (time - 0.01).toFixed(2);
                if (currTime < 0) {
                    clearInterval(App.timeHandle);
                    timeEl.textContent = parseInt(currTime).toFixed(2);
                    App.update();
                } else {
                    timeEl.textContent = currTime;
                }
            }, 10);
        },
        resetData: function () {
            var time = this.levels[this.level].time;
            document.getElementById('timing').textContent = time;
            document.getElementById('time').textContent = time;
            document.getElementById('level').textContent = this.level + 1;
            document.getElementById('levels').textContent = this.levels.length;
        },
        init: function () {
            // 重置时清理可能残留的拖影,避免在关卡切换瞬间出现视觉重叠
            cleanupAllDragShadows();
            document.getElementById('reset').disabled = true;
            this.resetData();
            imgArr = [1, 2, 3, 4, 5, 6, 7, 8, 9];
            this.render();
        },
        render: function () {
            image.onload = function () {
                // 取原图中心 1:1 区域,避免原图非正方形时边缘被裁/越界
                var w = image.naturalWidth;
                var h = image.naturalHeight;
                var size = Math.min(w, h);
                var sx = Math.floor((w - size) / 2);
                var sy = Math.floor((h - size) / 2);
                var tile = Math.floor(size / 3);
                // canvas 尺寸 = 单块像素,避免硬编码 300 导致原图非 900 时切片越界
                canvas.width = tile;
                canvas.height = tile;
                App._crop = { sx: sx, sy: sy, tile: tile };
                App.randomImage();
            };
            image.src = this.levels[this.level].image;
        },
        randomImage: function (flag) {
            flag = flag || false;
            if (flag) {
                imgArr.sort(function (a, b) {
                    return Math.random() - Math.random();
                });
            }
            var crop = this._crop;
            if (!crop) return; // 等待 render onload
            var sx = crop.sx, sy = crop.sy, tile = crop.tile;
            var index = 1;
            for (var i = 0; i < 3; i++) {
                for (var j = 0; j < 3; j++) {
                    ctx.clearRect(0, 0, tile, tile);
                    ctx.drawImage(image, sx + tile * j, sy + tile * i, tile, tile, 0, 0, tile, tile);
                    var li = lis[imgArr[index - 1] - 1];
                    var img = li.querySelector('img');
                    img.setAttribute('data-seq', index);
                    img.src = canvas.toDataURL('image/jpeg');
                    index++;
                }
            }
        },
        check: function () {
            var resArr = [];
            lis.forEach(function (li) {
                var img = li.querySelector('img');
                resArr.push(img.getAttribute("data-seq"));
            });
            if (resArr.join("") === oriArr.join("")) {
                setTimeout(function () {
                    clearInterval(App.timeHandle);
                    audioSuccess.currentTime = 0;
                    audioSuccess.play();
                    if (App.level >= App.levels.length - 1) {
                        showAlert('太厉害啦!所有关卡都通关了 🎉', '通关');
                        App.destory();
                    } else {
                        showConfirm('恭喜过关,是否继续挑战?', '继续?').then(function (ok) {
                            if (ok) {
                                App.level++;
                                document.getElementById('layer').style.display = '';
                                App.init();
                            }
                        });
                    }
                }, 300);
            }
        },
        update: function () {
            if (this.isComplete === false) {
                audioFailure.currentTime = 0;
                audioFailure.play();
                showAlert('再接再厉,下次一定! 💪', '时间到');
                document.getElementById('layer').style.display = '';
                document.getElementById('start').innerHTML = "再来一次";
                document.getElementById('reset').disabled = true;
            }
        },
        destory: function () {
            document.getElementById('reset').disabled = true;
            lis.forEach(function (li) {
                li.removeEventListener('touchstart', null);
                li.removeEventListener('touchend', null);
            });
            gameBox.style.border = 0;
        },
        start: function () {
            this.init();
            this.render();
            this.bind();
        },
    };

    // 只在页面顶部且下拉时阻止浏览器下拉刷新
    let startY = 0;
    gameBox.addEventListener('touchstart', function (e) {
        if (e.touches && e.touches.length === 1) {
            startY = e.touches[0].clientY;
            window._startY = startY;
        }
    }, { passive: false });
    gameBox.addEventListener('touchmove', function (e) {
        if (window.scrollY === 0 && e.touches && e.touches.length === 1) {
            let moveY = e.touches[0].clientY;
            if (moveY - startY > 0) {
                e.preventDefault();
            }
        }
    }, { passive: false });

    // 兜底:在 gameBox 上监听 touchend/touchcancel,确保即使 li 上的 touchend 没触发,拖影也会被清理
    gameBox.addEventListener('touchend', function () {
        cleanupAllDragShadows();
    }, false);
    gameBox.addEventListener('touchcancel', function () {
        cleanupAllDragShadows();
    }, false);

    // 关卡数据加载策略(按优先级):
    // 1. URL ?code=XXXX  → 调 API 拉关卡(前后端分离模式)
    // 2. window.GAME_LEVEL(Flask 模板注入的关卡,兼容旧路由)
    // 3. fallback:扫描 img/game/ 下的 1.png/2.png/...(传统静态模式)
    (async function loadLevel() {
        const urlParams = new URLSearchParams(location.search);
        const code = urlParams.get('code');

        if (code && window.API) {
            const r = await API.getLevelByCode(code);
            if (r.ok && r.data && r.data.level) {
                const lv = r.data.level;
                App.levels = [{
                    time: String(lv.time_limit),
                    image: API.absUrl(lv.image_url),
                }];
                console.log('[GAME] 从 API 加载关卡:', lv.name, '(', lv.share_code, ')');
                App.start();
                return;
            }
            showAlert('房间码无效: ' + code, '进不去');
            return;
        }

        if (window.GAME_LEVEL && window.GAME_LEVEL.image) {
            App.levels = [{
                time: String(window.GAME_LEVEL.time),
                image: window.GAME_LEVEL.image,
            }];
            console.log('[GAME] 使用注入关卡:', window.GAME_LEVEL.name || window.GAME_LEVEL.shareCode);
            App.start();
            return;
        }

        // Fallback:扫描 img/game/ 下的图片
        App.levels = await discoverLevels('./img/game');
        if (App.levels.length === 0) {
            showAlert('未在 img/game/ 下找到关卡图片,请将图片命名为 1.png、2.png、3.png ...', '无图');
            return;
        }
        App.start();
    })();
});