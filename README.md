# Bilibili Web IP 属地增强显示 (`bili-ip.user.js`)

基于 `bilibili-API-collect` 与最新版哔哩哔哩 Android 客户端 (`iBiliPlayer-bili.apk`) 接口分析实现的 Tampermonkey 用户脚本，在 B 站网页版各核心组件中展示 **IP 属地**，并严格区分 **主页 IP** 与 **发布 IP**。

## 核心区分：主页 IP vs 发布 IP

| 类型 | 含义 | 展示样式 | 数据来源 | 是否需要 `access_key` |
| --- | --- | --- | --- | --- |
| **主页 IP** | 账号近期常用 IP 属地 | 蓝色标签 `主页IP · 地区` | `app.bilibili.com/x/v2/space` (`card.space_tag` / `space_tag_bottom` 中 `type === "location"`) | **是**（内置 B 站 APP 扫码授权或手动粘贴） |
| **发布 IP**（视频） | 视频投稿时的 IP 属地 | 琥珀色标签 `发布IP · 地区` | 被动拦截 `view/detail`、`ranking/v2`、`popular` 的 `pub_location` + 懒加载 `app.bilibili.com/x/v2/view` | **否**（免登录可用） |
| **发布 IP**（评论） | 发送该评论/楼中楼时的 IP 属地 | 琥珀色标签 `发布IP · 地区` | `@run-at document-start` 拦截 `/x/v2/reply/*` 中的 `reply_control.location` | **否**（跟随网页登录态） |
| **发布 IP**（动态/专栏） | 动态/图文发布时的 IP 属地 | 琥珀色标签 `发布IP · 地区` | 视频动态取视频 `pub_location`；图文动态取 `pub_location_text` 或已授权时的 `dyn/space` / gRPC `DynDetail` (`ptime_location_text`) | 视频动态**否**；纯图文动态需授权 |

> **严格防混淆原则**：未授权 `access_key` 时，绝不用视频或评论的「发布 IP」冒充「主页 IP」。未授权状态下，主页与名片悬浮卡会显示可点击的 `主页IP · 需授权` 提示标签。

## 覆盖组件

- **个人主页** (`space.bilibili.com/<uid>`)：UP 主头部展示 `主页IP`。
- **用户名片悬浮卡**（全站通用）：支持评论区 `<bili-user-profile>` Shadow DOM 悬浮卡与动态/新版 `.bili-user-profile` 悬浮卡，显示 `主页IP`。
- **视频详情页** (`www.bilibili.com/video/*`)：视频元数据区显示视频 `发布IP`，UP 主信息卡/联合投稿人卡片显示 `主页IP`，右侧推荐视频卡片显示 `发布IP`。
- **评论区**（视频、动态、专栏、番剧）：支持新版 `bili-comments` 多层 Shadow DOM 与旧版评论区，同时覆盖主评论与楼中楼回复的 `发布IP`；可在设置中可选开启「评论区附加主页 IP」。
- **动态流与专栏** (`t.bilibili.com`、`space.bilibili.com/<uid>/dynamic`、`www.bilibili.com/opus/*`)：时间旁展示 `发布IP`，作者名旁展示 `主页IP`。
- **首页 / 热门 / 排行榜 / 搜索 / 空间投稿视频卡片**：先复用被动接口缓存，再通过 `IntersectionObserver` + 限流队列按需查询视频 `发布IP`。

## 安装与开发

1. 安装浏览器扩展 **Tampermonkey**（Chrome/Edge 需开启扩展详情页中的「允许运行用户脚本」）。
2. 将构建产物 [bili-ip.user.js](./bili-ip.user.js) 导入 Tampermonkey。
3. 如需查看「主页 IP」，点击页面上的 `主页IP · 需授权` 标签或 Tampermonkey 菜单中的「打开 Bilibili IP 设置 / 扫码授权」，使用手机哔哩哔哩客户端扫描二维码即可自动获取并保存本地 `access_key`。

### 本地构建与测试

```bash
npm run build      # 打包 src/ 为 bili-ip.user.js
npm test           # 运行 Node 单元测试
npm run test:e2e   # 使用 Patchright + .env Cookie 运行全页面实测
```
