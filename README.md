# WeChat Editorial Studio

**[Download the offline trial ZIP · 下载离线试用包](https://github.com/jcjclu/wechat-editorial-studio/releases/download/T0.6-preview.21/WES_T06_Preview21_Offline_Trial_2026-12-09.zip)** (T0.6-preview.21)

Unzip the download and open `studio-template-p0-dev.html` in Chrome. 解压后用 Chrome 打开该文件即可试用。

WeChat Editorial Studio is an offline editor for preparing WeChat Official Account articles. It supports article templates, paragraph styles, Source Lock, image placement, local reading previews, publication checks, and a Post ZIP for handoff. The interface supports Simplified Chinese, English, and French.

## Build and run

Run the following commands with Node.js. The build uses Node’s standard library.

```sh
node build.cjs
node --test smoke.test.cjs test-post-contents.cjs
```

Open the generated `studio-template-p0-dev.html` in Chrome. The launcher includes a fictional sample draft. To try the handoff, format the sample and choose **Delivery → Export full Post ZIP**. Its README and manifest describe the files and image order.

## Drafts and handoff

The editor uses browser storage for drafts, preferences, and images. Use **Backup & restore** to transfer a workspace or to create a backup before moving the launcher. Drafts and exported ZIPs can contain the article and original images.

Use the local phone preview to review layout. For publication, paste into the WeChat editor, add images there, and review the result on a phone.

## Feedback and support

Open **Settings → About the author** for the feedback email, the optional Ko-fi link, and the author’s GitHub profile.

## 中文快速开始

运行 `node build.cjs`，用 Chrome 打开生成的 `studio-template-p0-dev.html`。打开内置虚构样稿，完成排版后可通过「交付」导出 Post ZIP。迁移工作区前先从「备份与恢复」导出备份。
