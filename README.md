# WeChat Editorial Studio

**[Download the Preview 35 offline ZIP](https://raw.githubusercontent.com/jcjclu/wechat-editorial-studio/main/downloads/WES_T06_Preview35_Offline_Trial.zip)** · T0.6-preview.35 · [Release notes](CHANGELOG.md)

WeChat Editorial Studio is a free, local-first editor for preparing WeChat Official Account articles. Use it to import a draft, format text, place images and galleries, review the mobile layout, and hand off the finished article. The interface supports Simplified Chinese, English, and French.

## Start with the sample

1. Extract the ZIP and open **WES-Preview35.html** in desktop Chrome or Edge.
2. Select the circled **ⓘ** in the header and choose **Try the multimedia sample**, then **Open sample workspace**.
3. Try a template, place an image, or edit the swipeable gallery. Use **Workflow guide** under **ⓘ** to jump to the stage you need.
4. Open **Delivery & export** to copy the formatted body, including placed images and galleries. Paste into a WeChat draft, save and reopen it, then check a private preview on a phone. Choose **Export full Post ZIP** for a handoff package that includes the article and an image manifest.

## Drafts and backups

Drafts, preferences, and images are stored locally in the browser. Use **Workspace backup & restore** to keep a recoverable copy of your workspace or move to another browser or computer. Review any draft or ZIP before sharing it because it can contain your article and original images.

WeChat can show a width warning for content initially off-screen in a swipeable gallery. Check that the gallery scrolls on its own and that the article and captions fit on the phone.

## Build from source

The build uses Node.js standard-library modules.

    node build.cjs
    node --test smoke.test.cjs test-post-contents.cjs gallery-tests/model.test.cjs gallery-tests/slot-review.test.cjs

Open the generated **studio-template-p0-dev.html** in Chrome or Edge.

## Feedback

Open **Settings → About the author** for the feedback email, personal site and optional Ko-fi link.

## 中文快速开始

下载并解压后，用 Chrome 或 Edge 打开 **WES-Preview35.html**。点击右上角 **ⓘ → 试用多媒体示例 → 打开示例工作区**。从「工作流程与引导」跳到导入、排版、图片与图集、预览与核对、交付与备份。交付时可复制排版正文到微信，也可导出完整 Post ZIP。迁移工作区前，请先导出统一备份。
