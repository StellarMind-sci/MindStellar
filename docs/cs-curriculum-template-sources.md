# 计算机课程模板来源与整理规则

读取日期：2026-11-02（Asia/Tokyo）。模板是知星对上游公开课程地图的整理，不代表上游官方发布或学历认证。未复制课程视频、教材或作业答案。

## 覆盖范围

- [OSSU](https://github.com/ossu/computer-science)：README 课程表的63个课程／项目方向，加1个综合项目成果节点，共64节点、15领域。读取时 README blob SHA：`ae69b33e2c93d27a893d9ff8e79fe2e88e591ff9`。包括入门、核心、进阶与项目表；替代网站保留在上游课程说明中，未重复创建为必修。
- [CS 自学指南](https://github.com/PKUFlyingPig/cs-self-learning)：读取 [mkdocs.yml](https://github.com/PKUFlyingPig/cs-self-learning/blob/master/mkdocs.yml)、[CS学习规划](https://github.com/PKUFlyingPig/cs-self-learning/blob/master/docs/CS学习规划.md)及其114篇课程页，覆盖24个课程领域。工具参考文章、书单、使用指南、两篇方向综述不是额外课程节点；Missing Semester、DeCal 两门工具课程已收录。每节点链接回对应课程页，110节点另带页中课程资源入口，其余仍可从来源页访问资源。
- 课程源数据分别存于 `web/modules/skill-tree-curriculum-ossu.mjs` 与 `web/modules/skill-tree-curriculum-csdiy.mjs`；包含课程原名、原先修说明、工时依据、中文实践目标和课程 URL。没有宣称逐一验证第三方教学网站的可用性、价格或注册条件。

## 整理规则与边界

1. OSSU 核心课程与进阶选修分开；核心安全 C/C++ 与 Java 二选一，推荐主线选 C/C++，另一项仍在地图中；项目方向也不要求全修。保留可明确映射的先修连线，语言能力、高中数学、已完成核心等外部或组合条件写入阶段目标，不虚构图中不存在的课程。
2. CS 自学指南保持同领域多课程选项。只有来源明确指定、且没有“或同等能力”等替代条件的课程依赖转为连线；学科能力、语言基础与 OR 关系保留为先修文字。例如 CS61B→CS61A、ETH CA→DDCA、GAMES202→GAMES101。连线之外仍须阅读先修要求；学过等价内容的用户可通过现有前置豁免操作调整。
3. 推荐路线由知星整理，不冒充上游唯一推荐顺序。加入路线中课程的明确前置，避免路线遗漏其硬依赖。领域路线列出可选课程，不表示必须依次完成所有替代项。
4. OSSU 有周数与每周工时的课程按区间中值乘积换算分钟。来源没有完整工时（例如 Haskell、Prolog、线性代数直观视频）时明确标记模板估算；游戏项目6个月按约26周×5小时估算。CS 自学指南优先采用课程页预计工时，区间取中值，下限或不封顶的原说明保留；无总学时默认估算80小时，Zero to Hero 仅给约19小时视频，模板含实践估算60小时。CS571 根据12周×(2小时讲座+平均7小时作业)规划108小时。MIT 6.S184 的裸数20按20小时作模板估算。
5. 中文实践目标为模板编写的学习核对建议，课程版本的具体作业以原网页为准。来源访问受缓存或更新影响，此次记录是可读快照，不保证课程永远不变。
6. 模板实例化只复制结构、目标、工时与资料链接，生成新ID；个人笔记、知识库对象引用、学习分钟、SP投入与奖励不复制。追加时整组平移，保留原图。模板来源简介为静态目录信息，不扩大持久化格式的顶层白名单。

## 上游许可证

两仓库自有文档为MIT；链接指向的第三方课程、书籍、视频遵循各自许可。

### OSSU — MIT

[原始许可](https://github.com/ossu/computer-science/blob/master/LICENSE)

Copyright (c) 2015-2023 Open Source Society University

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

### CS 自学指南 — MIT

[原始许可](https://github.com/PKUFlyingPig/cs-self-learning/blob/master/LICENSE)

Copyright © <2021> <copyright Yinmin Zhong>

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
