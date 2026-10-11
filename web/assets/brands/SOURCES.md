# Timetable brand image sources

Retrieved and visually inspected on 2026-09-20. These are original PNG payloads embedded byte-for-byte as base64 data URIs in `web/modules/timetable-brand-icons.mjs`; no redrawing, generation, recoloring, cropping, or raster conversion was performed.

## Sources and mapping

| Export ID | Source page establishing provenance | Original asset | PNG size |
| --- | --- | --- | --- |
| `qq-friend` | [QQ official website](https://im.qq.com/index), icon link | [qq-logo.png](https://static-res.qq.com/static-res/imqq/qq-logo.png) | 62 x 62; 1167 bytes |
| `qq-zone` | [QQ Space official website](https://qzone.qq.com/), touch-icon link | [touch-icon-ipad-retina.png](https://qzonestyle.gtimg.cn/qzone/v8/index/touch-icon-ipad-retina.png) | 152 x 152; 5520 bytes |
| `wechat-friend` | [WeChat Open Platform](https://open.weixin.qq.com/), apple-touch-icon-precomposed link | [OTE0YTAw.png](https://res.wx.qq.com/a/wx_fed/assets/res/OTE0YTAw.png) | 180 x 180; 3247 bytes |
| `wechat-moments` | Same official WeChat source, **generic WeChat brand fallback** | Same original WeChat PNG; not a Moments-specific icon | 180 x 180; 3247 bytes |

The QQ PNG is the original penguin on transparency. QQ Space is the original yellow Z/star on blue. WeChat is the original white speech bubbles on green.

## Exact Moments gap and bounded research

A distinct original Moments/朋友圈 icon was not obtained or verified during this task. This does not assert that no official asset exists.

Inspected [WeChat's official homepage](https://weixin.qq.com/), [WeChat Open Platform](https://open.weixin.qq.com/), its linked [developer resource center](https://developers.weixin.qq.com/doc/oplatform/Mobile_App/Resource_Center_Homepage.html), and the official design resource path. The homepage links [WeDesign's former brand URL](https://wechat.design/standard/download/brand), which redirects via HTML to [WeDesign brand downloads](https://wechat.design/tool/brand/). The latter's published download titles contained no Moments/朋友圈-specific entry. No archives were claimed to have been exhaustively searched. Research stopped at this boundary.

`brandIcon('wechat-moments')` deliberately reuses the authenticated WeChat PNG. Its `data-brand-fallback="wechat"`, explanatory Chinese `alt`, and `title` explicitly identify the substitution. Keep the surrounding destination label “微信朋友圈”; do not describe this asset as the original Moments aperture icon. If the UI requires four distinct authentic marks, obtaining a verified original Moments asset remains outstanding.

## Usage, safety, and rights

Export: `brandIcon(id): string`. Supported IDs are the four listed above. Unknown or non-string input returns an empty string. Only fixed internal values appear in generated HTML, with no interpolation of caller input. The image is a passive `data:image/png;base64,...` payload; no remote requests, SVG scripts, imports, or dependencies are required. Layout and accessible button naming remain the caller's responsibility.

PNG embedding avoids a separate image file lookup under offline/file URLs. It does not by itself change browser restrictions on ES-module loading or a host page's Content Security Policy (which must permit `img-src data:`).

Tencent/QQ/WeChat names and marks remain the property of their respective rights holders. This record documents source usage and authenticity only; public availability is not a claim of trademark permission, redistribution license, endorsement, or affiliation. No such license was established in this task. The consuming project must assess permission and applicable brand requirements before publication.

