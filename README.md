<img src="./assets/logo.svg" alt="Bili IP" width="300" />

给 B 站网页版补上 IP 属地显示的油猴脚本，同时在用户悬浮名片中提供 UID 展示与一键复制。

[![GitHub](https://img.shields.io/badge/GitHub-Noctyn%2Fbili--ip-181717?logo=github)](https://github.com/Noctyn/bili-ip)
[![Greasy Fork](https://img.shields.io/badge/Greasy%20Fork-v1.3.7-red?logo=greasyfork)](https://greasyfork.org/zh-CN/scripts/609741)
[![Direct Install](https://img.shields.io/badge/Direct%20Install-%E4%B8%80%E9%94%AE%E5%AE%89%E8%A3%85%E8%84%9A%E6%9C%AC-00aeec?logo=tampermonkey&logoColor=white)](https://raw.githubusercontent.com/Noctyn/bili-ip/main/bili-ip.user.js)
[![Bilibili-Evolved](https://img.shields.io/badge/Bilibili--Evolved-%E5%8E%9F%E7%94%9F%E7%BB%84%E4%BB%B6%E7%89%88-fb7299?logo=bilibili&logoColor=white)](https://github.com/Noctyn/Bilibili-Evolved/tree/master/registry/lib/components/utils/bili-ip)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://github.com/Noctyn/bili-ip/blob/main/LICENSE)

---

## 预览

### 视频详情页
在视频播放量与发布时间旁显示投稿归属地（免扫码授权）。

![视频详情页](./docs/images/video.jpg)

### 评论区与楼中楼
在主评论与楼中楼回复的时间后方显示发表评论时的 IP 属地（需网页版已登录）。

![评论区与楼中楼](./docs/images/comments.jpg)

### 动态与用户悬浮名片
在动态流与动态详情的时间后方显示动态发布地；悬浮用户名或头像时，在签名下方以 B 站 App 同款 `[IP]` 与 `[UID]` 无框行样式展示账号归属地和数字 UID（点击 UID 可直接复制）。

![动态与悬浮名片](./docs/images/dynamic-and-hover.jpg)

### 个人主页
在空间头部右侧展示该用户的账号 IP 属地标签。

![个人主页](./docs/images/space-header.jpg)

<details>
<summary>设置与扫码授权弹窗截图</summary>
<p><img src="./docs/images/settings-modal.jpg" alt="设置与扫码弹窗" /></p>
</details>

---

## 支持位置

- **视频详情页**：播放量与发布时间旁，免授权直接显示
- **评论区及楼中楼**：每条评论时间后方，需网页版处于登录状态
- **动态与专栏**：发布时间后方；视频动态免授权，图文动态需扫码授权
- **个人主页**：空间头部用户名右侧，需扫码授权
- **用户悬浮名片**：评论区、动态页、视频 UP 主名片签名下方，同款显示 `[IP]` 属地与可点击复制的 `[UID]`
- **顶栏个人头像卡片**：展开后硬币与 B 币右侧同行显示 `IP属地`

---

## 安装与使用

1. 安装浏览器扩展 **Tampermonkey**（Chrome / Edge 需在扩展详情中开启「允许运行用户脚本」）。
2. 前往 [Greasy Fork 脚本页](https://greasyfork.org/zh-CN/scripts/609741) 安装，或直接打开 [bili-ip.user.js](https://raw.githubusercontent.com/Noctyn/bili-ip/main/bili-ip.user.js) 一键安装。
3. 需要查看个人主页、用户悬浮名片、顶栏头像卡片或图文动态属地时，点击页面上的 `点击扫码授权` / `需授权` 提示，或从油猴菜单打开「打开 Bilibili IP 设置 / 扫码授权」，用哔哩哔哩手机客户端扫码获取 `access_key`。

`access_key` 只保存在本地油猴存储中，仅用于请求 B 站接口。

### Bilibili-Evolved 原生组件版

如果你已经在使用 **Bilibili-Evolved**，无需再额外安装独立油猴脚本，可直接在组件市场分支 **[Noctyn/Bilibili-Evolved](https://github.com/Noctyn/Bilibili-Evolved)**（[组件源码](https://github.com/Noctyn/Bilibili-Evolved/tree/master/registry/lib/components/utils/bili-ip)）中获取原生组件 `biliIp`：

- 在 Bilibili-Evolved「设置 → 组件 → 添加 → 输入链接」中粘贴直链即可导入：`https://raw.githubusercontent.com/Noctyn/Bilibili-Evolved/master/registry/dist/components/utils/bili-ip.js`

---

## 项目仓库与反馈

- 源码与更新记录已开源在 GitHub：**[Noctyn/bili-ip](https://github.com/Noctyn/bili-ip)**（如果脚本对你有帮助，欢迎到仓库点个 Star）
- Bilibili-Evolved 原生组件版：**[Noctyn/Bilibili-Evolved](https://github.com/Noctyn/Bilibili-Evolved)**（[组件源码](https://github.com/Noctyn/Bilibili-Evolved/tree/master/registry/lib/components/utils/bili-ip) · [直链导入](https://raw.githubusercontent.com/Noctyn/Bilibili-Evolved/master/registry/dist/components/utils/bili-ip.js)）
- 遇到页面适配异常或有功能建议，欢迎在 [GitHub Issues](https://github.com/Noctyn/bili-ip/issues) 提交反馈

---

## 本地构建

```bash
npm run build   # 打包 src/ 为 bili-ip.user.js
npm test        # 运行单元测试
```

---

## 开源协议

[MIT](https://github.com/Noctyn/bili-ip/blob/main/LICENSE)
