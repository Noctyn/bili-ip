<div align="center">
  <img src="./assets/logo.svg" alt="bili-ip" width="340" />
  <p>参照哔哩哔哩官方客户端展示方式，在 B 站网页版对应位置以原生风格显示 <code>IP属地：&lt;地区&gt;</code>。</p>
  <p>
    <a href="https://raw.githubusercontent.com/Noctyn/bili-ip/main/bili-ip.user.js"><strong>一键安装 / 更新脚本 (bili-ip.user.js)</strong></a>
  </p>
</div>

## 展示位置与数据来源

仅在与官方 App 对齐的位置展示 IP 属地（加上网页端特有的用户名片卡片），不向首页视频卡、推荐侧栏或作者用户名旁插入多余标签：

| 页面 / 组件 | 展示位置 | 开发者口径（内部严格区分） | 数据来源 | 是否需要 `access_key` |
| --- | --- | --- | --- | --- |
| **个人主页** (`space.bilibili.com/<uid>`) | 主页头部状态栏 | 主页 IP | `app.bilibili.com/x/v2/space` (`space_tag` / `space_tag_bottom`) | **是** |
| **用户名片悬浮卡** (`bili-user-profile` / `.user-card-m-exp`) | 名片卡信息行 | 主页 IP | `app.bilibili.com/x/v2/space` | **是** |
| **顶栏个人头像卡片** (`.avatar-panel-popover`) | 昵称/等级下方居中信息行 | 主页 IP | `app.bilibili.com/x/v2/space` | **是** |
| **视频详情页** (`www.bilibili.com/video/*`) | 视频播放数/时间元数据栏 | 视频发布 IP | `view/detail`、`app.bilibili.com/x/v2/view` (`pub_location`) | **否** |
| **评论区 & 楼中楼** | 评论时间后方 | 评论发布 IP | 拦截 `/x/v2/reply/*` (`reply_control.location`) | **否**（跟随网页登录态） |
| **动态页 & 专栏** (`t.bilibili.com`、`*/dynamic`、`/opus/*`) | 发布时间后方 | 动态/图文发布 IP | 视频动态取 `pub_location`；图文取 `pub_location_text` / `dyn/space` / gRPC `DynDetail` | 视频动态**否**；纯图文需授权 |

> **开发约束**：程序内部严格区分「账号近期常用属地（主页 IP）」与「内容发布时的属地（发布 IP）」，未授权 `access_key` 时绝不用发布 IP 替代主页 IP，界面仅以原生 `IP属地：XX` 文本呈现。

## 安装与使用

1. 安装浏览器扩展 **Tampermonkey**（Chrome/Edge 需在扩展详情中开启「允许运行用户脚本」）。
2. 点击上方「一键安装」链接，或手动将 [bili-ip.user.js](https://raw.githubusercontent.com/Noctyn/bili-ip/main/bili-ip.user.js) 导入 Tampermonkey。
3. 如需查看个人主页、名片卡及图文动态属地，点击页面上的 `IP属地 · 需授权` 提示或菜单「打开 Bilibili IP 设置 / 扫码授权」，使用哔哩哔哩手机客户端扫码即可自动保存本地 `access_key`。

## 本地开发与测试

```bash
npm run build      # 读取 assets/icon.svg 并打包 src/ 为 bili-ip.user.js
npm test           # 运行 Node 单元测试
npm run test:e2e   # 使用 Patchright + .env Cookie 运行全页面实测
```

## License

[MIT](./LICENSE)
