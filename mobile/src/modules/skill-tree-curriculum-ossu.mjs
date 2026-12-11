// Adapted from OSSU, MIT license. See docs/cs-curriculum-template-sources.md.
export const ossuCourses = [
  {
    "id": "ossu-1",
    "group": "入门",
    "title": "Python 计算机科学入门",
    "course": "Introduction to Computer Science and Programming using Python",
    "objective": "用 Python 表达算法，完成练习并独立调试一个小程序。",
    "minutes": 6720,
    "effort": "按 OSSU 14 weeks × 6-10 hours/week 的区间中值估算",
    "prerequisite": "high school algebra",
    "depends": [],
    "kind": "入门",
    "url": "https://github.com/ossu/computer-science/blob/master/coursepages/intro-cs/README.md"
  },
  {
    "id": "ossu-2",
    "group": "核心 · 程序设计",
    "title": "系统化程序设计",
    "course": "Systematic Program Design",
    "objective": "按数据定义、样例和测试设计函数，提交可运行的结构化程序。",
    "minutes": 7020,
    "effort": "按 OSSU 13 weeks × 8-10 hours/week 的区间中值估算",
    "prerequisite": "none",
    "depends": [],
    "kind": "核心课程",
    "url": "https://github.com/ossu/computer-science/blob/master/coursepages/spd/README.md"
  },
  {
    "id": "ossu-3",
    "group": "核心 · 程序设计",
    "title": "基于类的程序设计",
    "course": "Class-based Program Design",
    "objective": "建立类与接口模型，用测试验证对象之间的协作。",
    "minutes": 5850,
    "effort": "按 OSSU 13 weeks × 5-10 hours/week 的区间中值估算",
    "prerequisite": "Systematic Program Design, High School Math",
    "depends": [
      "ossu-2"
    ],
    "kind": "核心课程",
    "url": "https://github.com/ossu/computer-science/blob/master/coursepages/class-based/README.md"
  },
  {
    "id": "ossu-4",
    "group": "核心 · 程序设计",
    "title": "程序设计语言",
    "course": "Programming Languages",
    "objective": "比较函数式与面向对象范式，用不同语言实现同一问题。",
    "minutes": 3960,
    "effort": "按 OSSU 11 weeks × 4-8 hours/week 的区间中值估算",
    "prerequisite": "Systematic Program Design",
    "depends": [
      "ossu-2"
    ],
    "kind": "核心课程",
    "url": "https://courses.cs.washington.edu/courses/cse341/19sp/#lectures"
  },
  {
    "id": "ossu-5",
    "group": "核心 · 程序设计",
    "title": "面向对象设计",
    "course": "Object-Oriented Design",
    "objective": "用抽象与组合组织项目，解释设计权衡并补齐测试。",
    "minutes": 5850,
    "effort": "按 OSSU 13 weeks × 5-10 hours/week 的区间中值估算",
    "prerequisite": "Class-based Program Design",
    "depends": [
      "ossu-3"
    ],
    "kind": "核心课程",
    "url": "https://course.ccs.neu.edu/cs3500f19/"
  },
  {
    "id": "ossu-6",
    "group": "核心 · 程序设计",
    "title": "软件架构",
    "course": "Software Architecture",
    "objective": "比较架构模式，为一个项目绘制模块关系并说明选择。",
    "minutes": 840,
    "effort": "按 OSSU 4 weeks × 2-5 hours/week 的区间中值估算",
    "prerequisite": "Object Oriented Design",
    "depends": [
      "ossu-5"
    ],
    "kind": "核心课程",
    "url": "https://www.coursera.org/learn/software-architecture"
  },
  {
    "id": "ossu-7",
    "group": "核心 · 数学",
    "title": "微积分 1A · 微分",
    "course": "Calculus 1A: Differentiation",
    "objective": "解释极限与导数，用求导与近似解决变化率问题。",
    "minutes": 6240,
    "effort": "按 OSSU 13 weeks × 6-10 hours/week 的区间中值估算",
    "prerequisite": "high school math",
    "depends": [],
    "kind": "核心课程",
    "url": "https://openlearninglibrary.mit.edu/courses/course-v1:MITx+18.01.1x+2T2019/about"
  },
  {
    "id": "ossu-8",
    "group": "核心 · 数学",
    "title": "微积分 1B · 积分",
    "course": "Calculus 1B: Integration",
    "objective": "掌握积分与微积分基本定理，完成积分建模习题。",
    "minutes": 5850,
    "effort": "按 OSSU 13 weeks × 5-10 hours/week 的区间中值估算",
    "prerequisite": "Calculus 1A",
    "depends": [
      "ossu-7"
    ],
    "kind": "核心课程",
    "url": "https://openlearninglibrary.mit.edu/courses/course-v1:MITx+18.01.2x+3T2019/about"
  },
  {
    "id": "ossu-9",
    "group": "核心 · 数学",
    "title": "微积分 1C · 级数",
    "course": "Calculus 1C: Coordinate Systems & Infinite Series",
    "objective": "处理坐标变换与无穷级数，判断收敛并说明推导。",
    "minutes": 2700,
    "effort": "按 OSSU 6 weeks × 5-10 hours/week 的区间中值估算",
    "prerequisite": "Calculus 1B",
    "depends": [
      "ossu-8"
    ],
    "kind": "核心课程",
    "url": "https://openlearninglibrary.mit.edu/courses/course-v1:MITx+18.01.3x+1T2020/about"
  },
  {
    "id": "ossu-10",
    "group": "核心 · 数学",
    "title": "计算机科学数学",
    "course": "Mathematics for Computer Science",
    "objective": "练习逻辑证明、归纳、图论与概率，用数学解释算法性质。",
    "minutes": 3900,
    "effort": "按 OSSU 13 weeks × 5 hours/week 的区间中值估算",
    "prerequisite": "Calculus 1C",
    "depends": [
      "ossu-9"
    ],
    "kind": "核心课程",
    "url": "https://openlearninglibrary.mit.edu/courses/course-v1:OCW+6.042J+2T2019/about"
  },
  {
    "id": "ossu-11",
    "group": "核心 · 开发工具",
    "title": "Missing Semester · 开发工具",
    "course": "The Missing Semester of Your CS Education",
    "objective": "用 Shell、编辑器、Git 与调试工具完成一次可复现的开发工作流。",
    "minutes": 1440,
    "effort": "按 OSSU 2 weeks × 12 hours/week 的区间中值估算",
    "prerequisite": "-",
    "depends": [],
    "kind": "核心课程",
    "url": "https://missing.csail.mit.edu/"
  },
  {
    "id": "ossu-12",
    "group": "核心 · 计算机系统",
    "title": "Nand2Tetris I · 硬件",
    "course": "Build a Modern Computer from First Principles: From Nand to Tetris",
    "objective": "从逻辑门实现算术单元、存储器与处理器，并运行机器码。",
    "minutes": 3600,
    "effort": "按 OSSU 6 weeks × 7-13 hours/week 的区间中值估算",
    "prerequisite": "C-like programming language",
    "depends": [],
    "kind": "核心课程",
    "url": "https://www.coursera.org/learn/build-a-computer"
  },
  {
    "id": "ossu-13",
    "group": "核心 · 计算机系统",
    "title": "Nand2Tetris II · 软件栈",
    "course": "Build a Modern Computer from First Principles: Nand to Tetris Part II",
    "objective": "实现虚拟机、编译器及基本运行库，使高级程序运行在自建计算机上。",
    "minutes": 5400,
    "effort": "按 OSSU 6 weeks × 12-18 hours/week 的区间中值估算",
    "prerequisite": "one of these programming languages, From Nand to Tetris Part I",
    "depends": [
      "ossu-12"
    ],
    "kind": "核心课程",
    "url": "https://www.coursera.org/learn/nand2tetris2"
  },
  {
    "id": "ossu-14",
    "group": "核心 · 计算机系统",
    "title": "OSTEP · 操作系统",
    "course": "Operating Systems: Three Easy Pieces",
    "objective": "通过实验解释虚拟化、并发和持久化，分析进程与存储行为。",
    "minutes": 5280,
    "effort": "按 OSSU 10-12 weeks × 6-10 hours/week 的区间中值估算",
    "prerequisite": "Nand to Tetris Part II",
    "depends": [
      "ossu-13"
    ],
    "kind": "核心课程",
    "url": "https://github.com/ossu/computer-science/blob/master/coursepages/ostep/README.md"
  },
  {
    "id": "ossu-15",
    "group": "核心 · 计算机系统",
    "title": "计算机网络 · 自顶向下",
    "course": "Computer Networking: a Top-Down Approach",
    "objective": "跟踪一次请求经过协议栈的过程，用抓包实验解释传输与路由。",
    "minutes": 3840,
    "effort": "按 OSSU 8 weeks × 4–12 hours/week 的区间中值估算",
    "prerequisite": "algebra, probability, basic CS",
    "depends": [],
    "kind": "核心课程",
    "url": "https://gaia.cs.umass.edu/kurose_ross/online_lectures.htm"
  },
  {
    "id": "ossu-16",
    "group": "核心 · 算法",
    "title": "算法设计与分析 I",
    "course": "Algorithms: Design and Analysis, Part 1",
    "objective": "实现分治、排序、图搜索算法，并推导时间复杂度。",
    "minutes": 2880,
    "effort": "按 OSSU 8 weeks × 4-8 hours/week 的区间中值估算",
    "prerequisite": "any programming language, Mathematics for Computer Science",
    "depends": [
      "ossu-10"
    ],
    "kind": "核心课程",
    "url": "https://www.edx.org/learn/algorithms/stanford-university-algorithms-design-and-analysis-part-1"
  },
  {
    "id": "ossu-17",
    "group": "核心 · 算法",
    "title": "算法设计与分析 II",
    "course": "Algorithms: Design and Analysis, Part 2",
    "objective": "实现贪心与动态规划，分析最短路及 NP 完全性。",
    "minutes": 2880,
    "effort": "按 OSSU 8 weeks × 4-8 hours/week 的区间中值估算",
    "prerequisite": "Algorithms Part 1",
    "depends": [
      "ossu-16"
    ],
    "kind": "核心课程",
    "url": "https://www.edx.org/learn/algorithms/stanford-university-algorithms-design-and-analysis-part-2"
  },
  {
    "id": "ossu-18",
    "group": "核心 · 安全",
    "title": "网络安全基础",
    "course": "Cybersecurity Fundamentals",
    "objective": "建立威胁模型，解释保密性、完整性与可用性的防护措施。",
    "minutes": 5280,
    "effort": "按 OSSU 8 weeks × 10-12 hours/week 的区间中值估算",
    "prerequisite": "-",
    "depends": [],
    "kind": "核心课程",
    "url": "https://www.edx.org/learn/cybersecurity/rochester-institute-of-technology-cybersecurity-fundamentals"
  },
  {
    "id": "ossu-19",
    "group": "核心 · 安全",
    "title": "安全编码原则",
    "course": "Principles of Secure Coding",
    "objective": "检查输入、权限和错误处理，在小程序中落实安全设计。",
    "minutes": 960,
    "effort": "按 OSSU 4 weeks × 4 hours/week 的区间中值估算",
    "prerequisite": "-",
    "depends": [],
    "kind": "核心课程",
    "url": "https://www.coursera.org/learn/secure-coding-principles"
  },
  {
    "id": "ossu-20",
    "group": "核心 · 安全",
    "title": "识别安全漏洞",
    "course": "Identifying Security Vulnerabilities",
    "objective": "分析漏洞产生条件，编写验证用例并说明修复思路。",
    "minutes": 960,
    "effort": "按 OSSU 4 weeks × 4 hours/week 的区间中值估算",
    "prerequisite": "-",
    "depends": [],
    "kind": "核心课程",
    "url": "https://www.coursera.org/learn/identifying-security-vulnerabilities"
  },
  {
    "id": "ossu-21",
    "group": "核心 · 安全",
    "title": "C/C++ 漏洞分析",
    "course": "Identifying Security Vulnerabilities in C/C++ Programming",
    "objective": "检查内存与边界错误，在授权实验中验证并修复漏洞。",
    "minutes": 1200,
    "effort": "按 OSSU 4 weeks × 5 hours/week 的区间中值估算",
    "prerequisite": "-",
    "depends": [],
    "kind": "核心安全二选一：C/C++ 与 Java 不必都学",
    "url": "https://www.coursera.org/learn/identifying-security-vulnerabilities-c-programming"
  },
  {
    "id": "ossu-22",
    "group": "核心 · 安全",
    "title": "Java 应用安全",
    "course": "Exploiting and Securing Vulnerabilities in Java Applications",
    "objective": "分析 Java 应用攻击面，在授权实验中加固输入与访问控制。",
    "minutes": 1200,
    "effort": "按 OSSU 4 weeks × 5 hours/week 的区间中值估算",
    "prerequisite": "-",
    "depends": [],
    "kind": "核心安全二选一：C/C++ 与 Java 不必都学",
    "url": "https://www.coursera.org/learn/exploiting-securing-vulnerabilities-java-applications"
  },
  {
    "id": "ossu-23",
    "group": "核心 · 应用",
    "title": "数据库 · 建模与理论",
    "course": "Databases: Modeling and Theory",
    "objective": "设计关系模型与约束，解释规范化及数据依赖。",
    "minutes": 1200,
    "effort": "按 OSSU 2 weeks × 10 hours/week 的区间中值估算",
    "prerequisite": "core programming",
    "depends": [
      "ossu-2",
      "ossu-3",
      "ossu-4",
      "ossu-5",
      "ossu-6"
    ],
    "kind": "核心课程",
    "url": "https://www.edx.org/learn/databases/stanford-university-databases-modeling-and-theory"
  },
  {
    "id": "ossu-24",
    "group": "核心 · 应用",
    "title": "数据库 · 关系与 SQL",
    "course": "Databases: Relational Databases and SQL",
    "objective": "编写查询与事务，验证连接、聚合和完整性约束。",
    "minutes": 1200,
    "effort": "按 OSSU 2 weeks × 10 hours/week 的区间中值估算",
    "prerequisite": "core programming",
    "depends": [
      "ossu-2",
      "ossu-3",
      "ossu-4",
      "ossu-5",
      "ossu-6"
    ],
    "kind": "核心课程",
    "url": "https://www.edx.org/learn/relational-databases/stanford-university-databases-relational-databases-and-sql"
  },
  {
    "id": "ossu-25",
    "group": "核心 · 应用",
    "title": "数据库 · 半结构化数据",
    "course": "Databases: Semistructured Data",
    "objective": "对比关系与半结构化表示，完成数据查询和转换练习。",
    "minutes": 1200,
    "effort": "按 OSSU 2 weeks × 10 hours/week 的区间中值估算",
    "prerequisite": "core programming",
    "depends": [
      "ossu-2",
      "ossu-3",
      "ossu-4",
      "ossu-5",
      "ossu-6"
    ],
    "kind": "核心课程",
    "url": "https://www.edx.org/learn/relational-databases/stanford-university-databases-semistructured-data"
  },
  {
    "id": "ossu-26",
    "group": "核心 · 应用",
    "title": "机器学习",
    "course": "Machine Learning",
    "objective": "训练监督与无监督模型，划分验证集并解释评估结果。",
    "minutes": 5940,
    "effort": "按 OSSU 11 weeks × 9 hours/week 的区间中值估算",
    "prerequisite": "Basic coding",
    "depends": [],
    "kind": "核心课程",
    "url": "https://www.deeplearning.ai/courses/machine-learning-specialization/"
  },
  {
    "id": "ossu-27",
    "group": "核心 · 应用",
    "title": "计算机图形学",
    "course": "Computer Graphics",
    "objective": "实现变换、光照和渲染流程，用图像验证数学模型。",
    "minutes": 4320,
    "effort": "按 OSSU 6 weeks × 12 hours/week 的区间中值估算",
    "prerequisite": "C++ or Java, Basic Linear Algebra",
    "depends": [],
    "kind": "核心课程",
    "url": "https://www.edx.org/learn/computer-graphics/the-university-of-california-san-diego-computer-graphics"
  },
  {
    "id": "ossu-28",
    "group": "核心 · 应用",
    "title": "软件工程导论",
    "course": "Software Engineering: Introduction",
    "objective": "迭代实现一个有测试的应用，记录需求、版本与协作过程。",
    "minutes": 3240,
    "effort": "按 OSSU 6 weeks × 8-10 hours/week 的区间中值估算",
    "prerequisite": "Core Programming, and a sizable project",
    "depends": [
      "ossu-2",
      "ossu-3",
      "ossu-4",
      "ossu-5",
      "ossu-6"
    ],
    "kind": "核心课程",
    "url": "https://www.edx.org/learn/software-engineering/university-of-british-columbia-software-engineering-introduction"
  },
  {
    "id": "ossu-29",
    "group": "核心 · 伦理",
    "title": "技术与工程伦理",
    "course": "Ethics, Technology and Engineering",
    "objective": "分析技术方案对不同群体的影响，写出有依据的伦理判断。",
    "minutes": 1080,
    "effort": "按 OSSU 9 weeks × 2 hours/week 的区间中值估算",
    "prerequisite": "none",
    "depends": [],
    "kind": "核心课程",
    "url": "https://www.coursera.org/learn/ethics-technology-engineering"
  },
  {
    "id": "ossu-30",
    "group": "核心 · 伦理",
    "title": "知识产权导论",
    "course": "Introduction to Intellectual Property",
    "objective": "区分版权、专利与许可，为项目整理合规的素材和依赖清单。",
    "minutes": 480,
    "effort": "按 OSSU 4 weeks × 2 hours/week 的区间中值估算",
    "prerequisite": "none",
    "depends": [],
    "kind": "核心课程",
    "url": "https://www.coursera.org/learn/introduction-intellectual-property"
  },
  {
    "id": "ossu-31",
    "group": "核心 · 伦理",
    "title": "数据隐私基础",
    "course": "Data Privacy Fundamentals",
    "objective": "梳理个人数据流，设计最小化收集与访问保护方案。",
    "minutes": 540,
    "effort": "按 OSSU 3 weeks × 3 hours/week 的区间中值估算",
    "prerequisite": "none",
    "depends": [],
    "kind": "核心课程",
    "url": "https://www.coursera.org/learn/northeastern-data-privacy"
  },
  {
    "id": "ossu-32",
    "group": "选修 · 程序设计",
    "title": "并行程序设计",
    "course": "Parallel Programming",
    "objective": "拆分可并行工作，测量加速比并分析同步开销。",
    "minutes": 1680,
    "effort": "按 OSSU 4 weeks × 6-8 hours/week 的区间中值估算",
    "prerequisite": "Scala programming",
    "depends": [],
    "kind": "进阶选修；建议先完成核心课程",
    "url": "https://www.coursera.org/learn/scala-parallel-programming"
  },
  {
    "id": "ossu-33",
    "group": "选修 · 程序设计",
    "title": "编译器",
    "course": "Compilers",
    "objective": "贯通词法、语法、语义与代码生成，完成编译器练习。",
    "minutes": 3780,
    "effort": "按 OSSU 9 weeks × 6-8 hours/week 的区间中值估算",
    "prerequisite": "none",
    "depends": [],
    "kind": "进阶选修；建议先完成核心课程",
    "url": "https://www.edx.org/learn/computer-science/stanford-university-compilers"
  },
  {
    "id": "ossu-34",
    "group": "选修 · 程序设计",
    "title": "Haskell 入门",
    "course": "Introduction to Haskell",
    "objective": "使用类型与纯函数表达程序，为递归和高阶函数编写测试。",
    "minutes": 4800,
    "effort": "模板估算；来源未给出完整周数与每周投入",
    "prerequisite": "-",
    "depends": [],
    "kind": "进阶选修；建议先完成核心课程",
    "url": "https://www.seas.upenn.edu/~cis194/fall16/"
  },
  {
    "id": "ossu-35",
    "group": "选修 · 程序设计",
    "title": "Prolog 逻辑编程",
    "course": "Learn Prolog Now!",
    "objective": "用事实、规则与查询建模问题，解释回溯和统一过程。",
    "minutes": 4800,
    "effort": "模板估算；来源未给出完整周数与每周投入",
    "prerequisite": "-",
    "depends": [],
    "kind": "进阶选修；建议先完成核心课程",
    "url": "https://www.let.rug.nl/bos/lpn//lpnpage.php?pageid=online"
  },
  {
    "id": "ossu-36",
    "group": "选修 · 程序设计",
    "title": "软件调试",
    "course": "Software Debugging",
    "objective": "复现缺陷并缩小故障范围，记录假设、实验与修复证据。",
    "minutes": 2880,
    "effort": "按 OSSU 8 weeks × 6 hours/week 的区间中值估算",
    "prerequisite": "Python, object-oriented programming",
    "depends": [],
    "kind": "进阶选修；建议先完成核心课程",
    "url": "https://www.youtube.com/playlist?list=PLAwxTw4SYaPkxK63TiT88oEe-AIBhr96A"
  },
  {
    "id": "ossu-37",
    "group": "选修 · 程序设计",
    "title": "软件测试",
    "course": "Software Testing",
    "objective": "设计有区分力的测试，评估覆盖并用变异或边界案例发现缺陷。",
    "minutes": 1440,
    "effort": "按 OSSU 4 weeks × 6 hours/week 的区间中值估算",
    "prerequisite": "Python, programming experience",
    "depends": [],
    "kind": "进阶选修；建议先完成核心课程",
    "url": "https://www.youtube.com/playlist?list=PLAwxTw4SYaPkWVHeC_8aSIbSxE_NXI76g"
  },
  {
    "id": "ossu-38",
    "group": "选修 · 计算机系统",
    "title": "计算结构 I · 数字电路",
    "course": "Computation Structures 1: Digital Circuits",
    "objective": "设计组合与时序电路，通过仿真验证状态转移。",
    "minutes": 3600,
    "effort": "按 OSSU 10 weeks × 6 hours/week 的区间中值估算",
    "prerequisite": "Nand2Tetris II",
    "depends": [
      "ossu-13"
    ],
    "kind": "进阶选修；建议先完成核心课程",
    "url": "https://learning.edx.org/course/course-v1:MITx+6.004.1x_3+3T2016"
  },
  {
    "id": "ossu-39",
    "group": "选修 · 计算机系统",
    "title": "计算结构 II · 体系结构",
    "course": "Computation Structures 2: Computer Architecture",
    "objective": "实现与分析指令执行路径，解释流水线与存储层次。",
    "minutes": 3600,
    "effort": "按 OSSU 10 weeks × 6 hours/week 的区间中值估算",
    "prerequisite": "Computation Structures 1",
    "depends": [
      "ossu-38"
    ],
    "kind": "进阶选修；建议先完成核心课程",
    "url": "https://learning.edx.org/course/course-v1:MITx+6.004.2x+3T2015"
  },
  {
    "id": "ossu-40",
    "group": "选修 · 计算机系统",
    "title": "计算结构 III · 组成原理",
    "course": "Computation Structures 3: Computer Organization",
    "objective": "分析处理器、存储与系统接口的配合，完成系统级练习。",
    "minutes": 3600,
    "effort": "按 OSSU 10 weeks × 6 hours/week 的区间中值估算",
    "prerequisite": "Computation Structures 2",
    "depends": [
      "ossu-39"
    ],
    "kind": "进阶选修；建议先完成核心课程",
    "url": "https://learning.edx.org/course/course-v1:MITx+6.004.3x_2+1T2017"
  },
  {
    "id": "ossu-41",
    "group": "选修 · 理论",
    "title": "计算理论",
    "course": "Theory of Computation",
    "objective": "构造自动机与归约，区分可判定性和计算复杂性。",
    "minutes": 7800,
    "effort": "按 OSSU 13 weeks × 10 hours/week 的区间中值估算",
    "prerequisite": "Mathematics for Computer Science, logic, algorithms",
    "depends": [
      "ossu-10",
      "ossu-17"
    ],
    "kind": "进阶选修；建议先完成核心课程",
    "url": "https://ocw.mit.edu/courses/18-404j-theory-of-computation-fall-2020/"
  },
  {
    "id": "ossu-42",
    "group": "选修 · 理论",
    "title": "计算几何",
    "course": "Computational Geometry",
    "objective": "实现几何数据结构与算法，验证退化情形和复杂度。",
    "minutes": 7680,
    "effort": "按 OSSU 16 weeks × 8 hours/week 的区间中值估算",
    "prerequisite": "algorithms, C++",
    "depends": [
      "ossu-17"
    ],
    "kind": "进阶选修；建议先完成核心课程",
    "url": "https://www.edx.org/learn/geometry/tsinghua-university-ji-suan-ji-he-computational-geometry"
  },
  {
    "id": "ossu-43",
    "group": "选修 · 理论",
    "title": "算法博弈论",
    "course": "Algorithmic Game Theory",
    "objective": "分析策略、均衡和机制设计，解释算法中的激励约束。",
    "minutes": 7200,
    "effort": "按 OSSU 10 weeks × 12 hours/week 的区间中值估算",
    "prerequisite": "Core Theory",
    "depends": [
      "ossu-17"
    ],
    "kind": "进阶选修；建议先完成核心课程",
    "url": "https://timroughgarden.org/f13/f13.html"
  },
  {
    "id": "ossu-44",
    "group": "选修 · 安全",
    "title": "Web 安全基础",
    "course": "Web Security Fundamentals",
    "objective": "在授权实验中识别 Web 攻击面，验证身份与输入防护。",
    "minutes": 1500,
    "effort": "按 OSSU 5 weeks × 4-6 hours/week 的区间中值估算",
    "prerequisite": "understanding basic web technologies",
    "depends": [],
    "kind": "进阶选修；建议先完成核心课程",
    "url": "https://www.edx.org/learn/computer-security/ku-leuven-web-security-fundamentals"
  },
  {
    "id": "ossu-45",
    "group": "选修 · 安全",
    "title": "安全治理与合规",
    "course": "Security Governance & Compliance",
    "objective": "建立风险清单，把安全要求转化为可检查的控制措施。",
    "minutes": 540,
    "effort": "按 OSSU 3 weeks × 3 hours/week 的区间中值估算",
    "prerequisite": "-",
    "depends": [],
    "kind": "进阶选修；建议先完成核心课程",
    "url": "https://www.coursera.org/learn/security-governance-compliance"
  },
  {
    "id": "ossu-46",
    "group": "选修 · 安全",
    "title": "数字取证",
    "course": "Digital Forensics Concepts",
    "objective": "保存证据链，分析实验数据并形成可追溯的取证结论。",
    "minutes": 450,
    "effort": "按 OSSU 3 weeks × 2-3 hours/week 的区间中值估算",
    "prerequisite": "Core Security",
    "depends": [
      "ossu-18",
      "ossu-19",
      "ossu-20"
    ],
    "kind": "进阶选修；建议先完成核心课程",
    "url": "https://www.coursera.org/learn/digital-forensics-concepts"
  },
  {
    "id": "ossu-47",
    "group": "选修 · 安全",
    "title": "安全开发 · 需求与设计",
    "course": "Secure Software Development: Requirements, Design, and Reuse",
    "objective": "从威胁模型导出安全需求，评估复用组件的风险。",
    "minutes": 630,
    "effort": "按 OSSU 7 weeks × 1-2 hours/week 的区间中值估算",
    "prerequisite": "Core Programming and Core Security",
    "depends": [
      "ossu-2",
      "ossu-3",
      "ossu-4",
      "ossu-5",
      "ossu-6",
      "ossu-18",
      "ossu-19",
      "ossu-20"
    ],
    "kind": "进阶选修；建议先完成核心课程",
    "url": "https://www.edx.org/learn/software-development/the-linux-foundation-secure-software-development-requirements-design-and-reuse"
  },
  {
    "id": "ossu-48",
    "group": "选修 · 安全",
    "title": "安全开发 · 实现",
    "course": "Secure Software Development: Implementation",
    "objective": "把安全需求落实为代码与依赖管理，编写验证用例。",
    "minutes": 630,
    "effort": "按 OSSU 7 weeks × 1-2 hours/week 的区间中值估算",
    "prerequisite": "Secure Software Development: Requirements, Design, and Reuse",
    "depends": [
      "ossu-47"
    ],
    "kind": "进阶选修；建议先完成核心课程",
    "url": "https://www.edx.org/learn/software-development/the-linux-foundation-secure-software-development-implementation"
  },
  {
    "id": "ossu-49",
    "group": "选修 · 安全",
    "title": "安全开发 · 验证",
    "course": "Secure Software Development: Verification and More Specialized Topics",
    "objective": "综合审查、测试与专门验证方法，产出安全检查记录。",
    "minutes": 630,
    "effort": "按 OSSU 7 weeks × 1-2 hours/week 的区间中值估算",
    "prerequisite": "Secure Software Development: Implementation",
    "depends": [
      "ossu-48"
    ],
    "kind": "进阶选修；建议先完成核心课程",
    "url": "https://www.edx.org/learn/software-engineering/the-linux-foundation-secure-software-development-verification-and-more-specialized-topics"
  },
  {
    "id": "ossu-50",
    "group": "选修 · 数学",
    "title": "线性代数的本质",
    "course": "Essence of Linear Algebra",
    "objective": "用几何解释向量、矩阵和特征值，连接公式与直观图像。",
    "minutes": 600,
    "effort": "模板估算；来源未给出完整周数与每周投入",
    "prerequisite": "high school math",
    "depends": [],
    "kind": "进阶选修；建议先完成核心课程",
    "url": "https://www.youtube.com/playlist?list=PLZHQObOWTQDPD3MizzM2xVFitgF8hE_ab"
  },
  {
    "id": "ossu-51",
    "group": "选修 · 数学",
    "title": "线性代数",
    "course": "Linear Algebra",
    "objective": "求解线性系统，分析子空间、正交与特征分解。",
    "minutes": 10080,
    "effort": "按 OSSU 14 weeks × 12 hours/week 的区间中值估算",
    "prerequisite": "corequisite: Essence of Linear Algebra",
    "depends": [],
    "kind": "进阶选修；建议先完成核心课程",
    "url": "https://ocw.mit.edu/courses/mathematics/18-06sc-linear-algebra-fall-2011/"
  },
  {
    "id": "ossu-52",
    "group": "选修 · 数学",
    "title": "数值方法",
    "course": "Introduction to Numerical Methods",
    "objective": "实现数值计算方法，比较误差、稳定性与收敛性。",
    "minutes": 10080,
    "effort": "按 OSSU 14 weeks × 12 hours/week 的区间中值估算",
    "prerequisite": "Linear Algebra",
    "depends": [
      "ossu-51"
    ],
    "kind": "进阶选修；建议先完成核心课程",
    "url": "https://ocw.mit.edu/courses/mathematics/18-335j-introduction-to-numerical-methods-spring-2019/index.htm"
  },
  {
    "id": "ossu-53",
    "group": "选修 · 数学",
    "title": "形式逻辑",
    "course": "Introduction to Formal Logic",
    "objective": "把自然语言命题形式化，构造证明并检查推理有效性。",
    "minutes": 3600,
    "effort": "按 OSSU 10 weeks × 4-8 hours/week 的区间中值估算",
    "prerequisite": "Set Theory",
    "depends": [],
    "kind": "进阶选修；建议先完成核心课程",
    "url": "https://forallx.openlogicproject.org/"
  },
  {
    "id": "ossu-54",
    "group": "选修 · 数学",
    "title": "概率论",
    "course": "Probability",
    "objective": "建立随机变量模型，推导分布、条件概率与期望。",
    "minutes": 6750,
    "effort": "按 OSSU 15 weeks × 5-10 hours/week 的区间中值估算",
    "prerequisite": "Differentiation and Integration",
    "depends": [
      "ossu-8"
    ],
    "kind": "进阶选修；建议先完成核心课程",
    "url": "https://stat110.hsites.harvard.edu/"
  },
  {
    "id": "ossu-55",
    "group": "项目 · 综合实践",
    "title": "Full Stack Open · 全栈项目",
    "course": "Fullstack Open",
    "objective": "构建前后端应用，加入测试、数据存储与部署流程。",
    "minutes": 10800,
    "effort": "按 OSSU 12 weeks × 15 hours/week 的区间中值估算",
    "prerequisite": "programming",
    "depends": [],
    "kind": "项目方向，任选适合的方向",
    "url": "https://fullstackopen.com/en/"
  },
  {
    "id": "ossu-56",
    "group": "项目 · 综合实践",
    "title": "Modern Robotics · 机器人项目",
    "course": "Modern Robotics",
    "objective": "建立运动学与控制模型，用仿真验证机器人任务。",
    "minutes": 5460,
    "effort": "按 OSSU 26 weeks × 2-5 hours/week 的区间中值估算",
    "prerequisite": "freshman-level physics, linear algebra, calculus, linear ordinary differential equations",
    "depends": [
      "ossu-7",
      "ossu-8",
      "ossu-51"
    ],
    "kind": "项目方向，任选适合的方向",
    "url": "https://modernrobotics.northwestern.edu"
  },
  {
    "id": "ossu-57",
    "group": "项目 · 综合实践",
    "title": "数据挖掘项目",
    "course": "Data Mining (Specialization)",
    "objective": "从数据清洗到模式发现完成一次分析，解释结果的适用边界。",
    "minutes": 6300,
    "effort": "按 OSSU 30 weeks × 2-5 hours/week 的区间中值估算",
    "prerequisite": "machine learning",
    "depends": [
      "ossu-26"
    ],
    "kind": "项目方向，任选适合的方向",
    "url": "https://www.coursera.org/specializations/data-mining"
  },
  {
    "id": "ossu-58",
    "group": "项目 · 综合实践",
    "title": "大数据项目",
    "course": "Big Data (Specialization)",
    "objective": "搭建数据处理流程，分析分布式计算中的规模与容错。",
    "minutes": 7200,
    "effort": "按 OSSU 30 weeks × 3-5 hours/week 的区间中值估算",
    "prerequisite": "none",
    "depends": [],
    "kind": "项目方向，任选适合的方向",
    "url": "https://www.coursera.org/specializations/big-data"
  },
  {
    "id": "ossu-59",
    "group": "项目 · 综合实践",
    "title": "物联网项目",
    "course": "Internet of Things (Specialization)",
    "objective": "连接设备、通信与应用，在原型中验证数据采集链路。",
    "minutes": 5400,
    "effort": "按 OSSU 30 weeks × 1-5 hours/week 的区间中值估算",
    "prerequisite": "strong programming",
    "depends": [],
    "kind": "项目方向，任选适合的方向",
    "url": "https://www.coursera.org/specializations/internet-of-things"
  },
  {
    "id": "ossu-60",
    "group": "项目 · 综合实践",
    "title": "云计算项目",
    "course": "Cloud Computing (Specialization)",
    "objective": "部署可观测的云端服务，评估伸缩、故障和成本权衡。",
    "minutes": 7200,
    "effort": "按 OSSU 30 weeks × 2-6 hours/week 的区间中值估算",
    "prerequisite": "C++ programming",
    "depends": [],
    "kind": "项目方向，任选适合的方向",
    "url": "https://www.coursera.org/specializations/cloud-computing"
  },
  {
    "id": "ossu-61",
    "group": "项目 · 综合实践",
    "title": "数据科学项目",
    "course": "Data Science (Specialization)",
    "objective": "提出问题、整理数据、建模评估并发布可复现分析。",
    "minutes": 9030,
    "effort": "按 OSSU 43 weeks × 1-6 hours/week 的区间中值估算",
    "prerequisite": "none",
    "depends": [],
    "kind": "项目方向，任选适合的方向",
    "url": "https://www.coursera.org/specializations/jhu-data-science"
  },
  {
    "id": "ossu-62",
    "group": "项目 · 综合实践",
    "title": "Scala 函数式项目",
    "course": "Functional Programming in Scala (Specialization)",
    "objective": "用函数组合与不可变数据实现项目，验证并发和抽象设计。",
    "minutes": 7830,
    "effort": "按 OSSU 29 weeks × 4-5 hours/week 的区间中值估算",
    "prerequisite": "One year programming experience",
    "depends": [],
    "kind": "项目方向，任选适合的方向",
    "url": "https://www.coursera.org/specializations/scala"
  },
  {
    "id": "ossu-63",
    "group": "项目 · 综合实践",
    "title": "Unity 游戏开发项目",
    "course": "Game Design and Development with Unity 2020 (Specialization)",
    "objective": "完成可玩的交互原型，迭代玩法、反馈与发布流程。",
    "minutes": 7800,
    "effort": "模板估算；来源未给出完整周数与每周投入",
    "prerequisite": "programming, interactive design",
    "depends": [],
    "kind": "项目方向，任选适合的方向",
    "url": "https://www.coursera.org/specializations/game-design-and-development"
  },
  {
    "id": "ossu-capstone",
    "group": "项目 · 综合实践",
    "title": "综合项目 · 设计、实现与展示",
    "course": "OSSU Final Project",
    "objective": "选择真实问题，完成可运行成果、测试和使用说明；公开展示允许分享的内容并邀请反馈。",
    "minutes": 7200,
    "effort": "模板估算，可按项目范围调整",
    "prerequisite": "完成核心课程与所选方向的相关进阶课程；项目方向无需全部完成。",
    "depends": [],
    "kind": "综合实践；完成能力以成果核对，投入时长仅用于规划",
    "url": "https://github.com/ossu/computer-science#final-project"
  }
];
