<div align="center">
  <img src="./assets/logo.svg" alt="Bili IP" width="320" />
  <p>给 B 站网页版补上 IP 属地显示的油猴脚本。</p>
  <p>
    <a href="https://raw.githubusercontent.com/Noctyn/bili-ip/main/bili-ip.user.js"><strong>安装脚本 (bili-ip.user.js)</strong></a>
  </p>
</div>

## 预览

| 视频页与 UP 主名片 | 评论区与楼中楼 |
| :---: | :---: |
| ![视频页与 UP 主名片](./docs/images/video-and-up-card.jpg) | ![评论区与楼中楼](./docs/images/comments.jpg) |

| 动态与悬浮名片 | 个人主页 |
| :---: | :---: |
| ![动态与悬浮名片](./docs/images/dynamic-and-hover.jpg) | ![个人主页](./docs/images/space-header.jpg) |

<details>
<summary>设置与扫码弹窗截图</summary>

![设置与扫码弹窗](./docs/images/settings-modal.jpg)

</details>

## 支持位置

| 页面 | 显示位置 | 说明 |
| --- | --- | --- |
| 视频详情页 | 播放量与发布时间旁 | 免授权 |
| 评论区及楼中楼 | 评论时间后方 | 需网页版已登录 |
| 动态与专栏 | 发布时间后方 | 视频动态免授权；图文动态需扫码授权 |
| 个人主页 | 主页头部 | 需扫码授权 |
| 用户悬浮名片与顶栏头像卡片 | 名片信息行 / 硬币栏右侧 | 需扫码授权 |

## 安装与使用

1. 安装浏览器扩展 **Tampermonkey**（Chrome / Edge 需在扩展详情中开启「允许运行用户脚本」）。
2. 打开 [bili-ip.user.js](https://raw.githubusercontent.com/Noctyn/bili-ip/main/bili-ip.user.js) 安装脚本。
3. 需要查看个人主页、用户悬浮名片或图文动态属地时，点击页面上的 `需授权` 提示，或从油猴菜单打开「打开 Bilibili IP 设置 / 扫码授权」，用哔哩哔哩手机客户端扫码获取 `access_key`。

`access_key` 只保存在本地油猴存储中，仅用于请求 B 站接口。

## 本地构建

```bash
npm run build   # 打包 src/ 为 bili-ip.user.js
npm test        # 运行单元测试
```

## 开源协议

[MIT](./LICENSE)
