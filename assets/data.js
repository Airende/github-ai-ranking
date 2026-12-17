/*
 * AI GitHub 涨星榜 · 内置演示数据
 * ---------------------------------------------------------------
 * 榜单层级：11 个平级的一级榜单（日榜 / 周榜 / 月榜 + 8 个 AI 分类榜），
 * 每个榜单各自独立展示 Top 20，并各自独立记录周期快照：
 *   rankings[boardId] = [{ id, growth（本周期新增 Star）, delta（较该榜上一期快照的名次变化） }]
 *   delta：正数 = 上升 N 位；负数 = 下降 N 位；0 = 持平；null = 新上榜
 * 接入 FastAPI 后端后，把 window.AIHN_DATA 换成接口返回即可（字段结构保持一致）。
 */
window.AIHN_DATA = {
  meta: {
    demo: true,
    lastUpdate: "2026-12-17T10:42:00+08:00",
    cooldownHours: 6,
    topN: 20
  },

  languages: {
    "Python": "#3572A5",
    "TypeScript": "#3178C6",
    "JavaScript": "#E8D44D",
    "Go": "#00ADD8",
    "Rust": "#DEA584",
    "C++": "#F34B7D",
    "C": "#555555",
    "C#": "#178600",
    "Jupyter Notebook": "#DA5B0B",
    "Markdown": "#083FA1",
    "MDX": "#FCB32C",
    "HTML": "#E34C26"
  },

  /* 一级榜单：period 为周期榜，category 为分类榜，11 个榜单完全平级 */
  boards: [
    { id: "daily", type: "period", name: "日榜", tab: "日榜", eyebrow: "DAILY TRENDING", prev: "对比昨日榜单", desc: "全站 AI 开源项目 24 小时涨星 Top 20" },
    { id: "weekly", type: "period", name: "周榜", tab: "周榜", eyebrow: "WEEKLY TRENDING", prev: "对比上周榜单", desc: "全站 AI 开源项目 7 天涨星 Top 20" },
    { id: "monthly", type: "period", name: "月榜", tab: "月榜", eyebrow: "MONTHLY TRENDING", prev: "对比上月榜单", desc: "全站 AI 开源项目 30 天涨星 Top 20" },
    { id: "agent", type: "category", name: "Agent / 智能体", tab: "Agent/智能体", eyebrow: "CATEGORY · AGENT", prev: "对比上次快照", desc: "自动化工作流、多智能体框架" },
    { id: "multimodal", type: "category", name: "视频 / 图像 / 音频", tab: "视频/图像/音频", eyebrow: "CATEGORY · MULTIMODAL", prev: "对比上次快照", desc: "多模态生成、剪辑、语音、数字人" },
    { id: "productivity", type: "category", name: "办公与效率", tab: "办公与效率", eyebrow: "CATEGORY · PRODUCTIVITY", prev: "对比上次快照", desc: "写作、笔记、日程、日常工作提效" },
    { id: "devtools", type: "category", name: "开发与编程工具", tab: "开发与编程工具", eyebrow: "CATEGORY · DEVTOOLS", prev: "对比上次快照", desc: "AI 编程助手、MCP、CLI、开发框架" },
    { id: "inference", type: "category", name: "模型与推理优化", tab: "模型与推理优化", eyebrow: "CATEGORY · INFERENCE", prev: "对比上次快照", desc: "模型量化、加速、微调、部署优化" },
    { id: "gaming", type: "category", name: "AI 游戏与交互", tab: "AI 游戏与交互", eyebrow: "CATEGORY · GAMING", prev: "对比上次快照", desc: "游戏 NPC、生成式互动、娱乐应用" },
    { id: "rag", type: "category", name: "知识库 / RAG", tab: "知识库/RAG", eyebrow: "CATEGORY · RAG", prev: "对比上次快照", desc: "检索增强、文档问答、记忆系统" },
    { id: "learning", type: "category", name: "学习资料 / 精选合集", tab: "学习资料/精选合集", eyebrow: "CATEGORY · LEARNING", prev: "对比上次快照", desc: "教程、Awesome 列表、论文汇总" }
  ],

  projects: {
    "langgenius/dify": {
      category: "agent", lang: "TypeScript", stars: 121000, updated: "2026-12-17T06:50:00+08:00",
      tags: ["应用编排", "RAG", "私有部署"],
      descEn: "Production-ready platform for agentic workflow development.",
      desc: "面向生产环境的智能体应用开发平台，把提示词编排、知识库、工具调用与可观测性整合在同一个界面里，支持私有化部署，适合团队快速上线 AI 应用。"
    },
    "n8n-io/n8n": {
      category: "agent", lang: "TypeScript", stars: 141000, updated: "2026-12-16T05:02:00+08:00",
      tags: ["工作流自动化", "低代码", "自托管"],
      descEn: "Fair-code workflow automation platform with native AI capabilities.",
      desc: "开源的工作流自动化平台，用可视化画布把上百种应用、接口与大模型节点连成自动化流程，支持自托管与代码节点，适合搭建企业内部 AI 助手与业务自动化。"
    },
    "browser-use/browser-use": {
      category: "agent", lang: "Python", stars: 69500, updated: "2026-12-16T04:33:00+08:00",
      tags: ["浏览器自动化", "网页操作", "智能体"],
      descEn: "Make websites accessible for AI agents.",
      desc: "让 AI 直接操作浏览器的开源框架，把网页元素转换成模型容易理解的结构，自动完成点击、填表与信息采集，适合搭建网页自动化流程与浏览器智能体。"
    },
    "OpenHands/OpenHands": {
      category: "agent", lang: "Python", stars: 63500, updated: "2026-12-16T14:06:00+08:00",
      tags: ["软件工程", "沙箱", "自动修复"],
      descEn: "OpenHands: Code Less, Make More.",
      desc: "开源的软件工程智能体，能在隔离沙箱中读写代码、执行命令、运行测试并提交改动，像一名远程实习工程师，适合自动修复缺陷与处理重复开发任务。"
    },
    "microsoft/OmniParser": {
      category: "agent", lang: "Python", stars: 17400, updated: "2026-12-16T03:08:00+08:00",
      tags: ["界面解析", "截图理解", "屏幕操作"],
      descEn: "Screen parsing tool towards pure vision based GUI agent.",
      desc: "把界面截图解析成可交互元素的视觉工具，能识别按钮、图标与文字位置并输出结构化描述，常被用作电脑操作类智能体的眼睛，提升点击与定位准确率。"
    },
    "Skyvern-AI/skyvern": {
      category: "agent", lang: "Python", stars: 16500, updated: "2026-12-16T13:47:00+08:00",
      tags: ["浏览器智能体", "表单填写", "流程自动化"],
      descEn: "Automate browser-based workflows with LLMs and computer vision.",
      desc: "用大模型理解网页并驱动浏览器的自动化工具，擅长处理验证码、动态表单等传统脚本难以应对的流程，适合招聘投递、保险报价等网页批量操作场景。"
    },
    "Significant-Gravitas/AutoGPT": {
      category: "agent", lang: "TypeScript", stars: 182000, updated: "2026-12-16T09:35:00+08:00",
      tags: ["通用智能体", "自主任务", "可视化搭建"],
      descEn: "AutoGPT is the vision of accessible AI for everyone.",
      desc: "最早引爆自主智能体概念的开源项目，给定目标后能自行拆解任务、调用搜索与代码工具并持续迭代，如今已进化为可视化智能体搭建平台。"
    },
    "microsoft/autogen": {
      category: "agent", lang: "Python", stars: 51000, updated: "2026-12-16T18:18:00+08:00",
      tags: ["多智能体", "事件驱动", "微软"],
      descEn: "A programming framework for agentic AI.",
      desc: "微软开源的多智能体开发框架，用事件驱动的方式组织多个 Agent 分工协作，支持工具调用与人工介入，适合研究原型与复杂业务流程编排。"
    },
    "crewAIInc/crewAI": {
      category: "agent", lang: "Python", stars: 42000, updated: "2026-12-17T04:50:00+08:00",
      tags: ["角色协作", "任务编排", "轻量框架"],
      descEn: "Framework for orchestrating role-playing, autonomous AI agents.",
      desc: "以角色、任务与团队为核心的多智能体框架，几行代码就能让不同人设的 Agent 协作完成调研、写作或数据分析，上手成本低，社区模板丰富。"
    },
    "FoundationAgents/MetaGPT": {
      category: "agent", lang: "Python", stars: 54000, updated: "2026-12-17T05:57:00+08:00",
      tags: ["虚拟团队", "需求分析", "多角色"],
      descEn: "The Multi-Agent Framework.",
      desc: "把一句话需求拆解成产品、架构、开发、测试等虚拟角色接力完成的智能体框架，适合验证 AI 软件公司式的协作，也是学习多智能体设计的好样本。"
    },
    "langchain-ai/langgraph": {
      category: "agent", lang: "Python", stars: 28000, updated: "2026-12-16T03:03:00+08:00",
      tags: ["状态图", "有状态智能体", "LangChain"],
      descEn: "Build resilient language agents as graphs.",
      desc: "LangChain 团队推出的有状态智能体编排框架，用图结构描述节点、边与检查点，适合构建需要记忆、分支与人工介入的长流程 Agent 应用。"
    },
    "FlowiseAI/Flowise": {
      category: "agent", lang: "TypeScript", stars: 42500, updated: "2026-12-16T18:29:00+08:00",
      tags: ["拖拽搭建", "LLM 应用", "可视化"],
      descEn: "Drag & drop UI to build your customized LLM flow.",
      desc: "拖拽式搭建大模型应用的界面工具，内置智能体、知识库检索与工具调用节点，产品与业务同学也能快速做出聊天机器人和内部问答，支持私有部署。"
    },
    "block/goose": {
      category: "agent", lang: "Rust", stars: 25500, updated: "2026-12-16T10:59:00+08:00",
      tags: ["本地智能体", "桌面端", "MCP"],
      descEn: "An open source, extensible AI agent that goes beyond code suggestions.",
      desc: "开源的本地 AI 智能体，直接跑在你的电脑上，能读写文件、运行命令并调用 MCP 工具，把重复的工程操作交给它执行，代码与数据不必离开本机。"
    },
    "kortix-ai/suna": {
      category: "agent", lang: "TypeScript", stars: 23500, updated: "2026-12-16T23:43:00+08:00",
      tags: ["通用助手", "自托管", "任务执行"],
      descEn: "Suna - Open Source Generalist AI Agent.",
      desc: "开源的通用 AI 助手，能理解自然语言任务并调用浏览器、文件与命令行工具完成执行，界面友好且可自托管，适合想搭私有通用智能体的团队。"
    },
    "coleam00/Archon": {
      category: "agent", lang: "TypeScript", stars: 13800, updated: "2026-12-16T13:40:00+08:00",
      tags: ["上下文工程", "任务编排", "编码助手"],
      descEn: "The knowledge and task management backbone for AI coding assistants.",
      desc: "为 AI 编程助手提供上下文与任务编排的智能体框架，把知识库、文档检索和开发任务串起来，让编码 Agent 动手前先查清项目约定与历史决策。"
    },
    "QwenLM/Qwen-Agent": {
      category: "agent", lang: "Python", stars: 12800, updated: "2026-12-16T05:07:00+08:00",
      tags: ["通义千问", "函数调用", "代码解释器"],
      descEn: "Agent framework and applications built upon Qwen.",
      desc: "基于通义千问的智能体框架，内置函数调用、代码解释器、知识库检索与多智能体支持，中文文档为主，适合国内开发者快速搭建带工具的对话助手。"
    },
    "agno-agi/agno": {
      category: "agent", lang: "Python", stars: 17500, updated: "2026-12-17T07:30:00+08:00",
      tags: ["高性能", "多模态智能体", "模型无关"],
      descEn: "A lightweight library for building multi-modal agents.",
      desc: "主打高性能与模型无关的智能体开发框架，内置记忆、知识库、工具调用与多智能体团队，启动开销小，适合把智能体服务部署到生产环境的团队。"
    },
    "openai/openai-agents-python": {
      category: "agent", lang: "Python", stars: 11500, updated: "2026-12-16T15:09:00+08:00",
      tags: ["官方 SDK", "多智能体", "护栏机制"],
      descEn: "A lightweight, powerful framework for multi-agent workflows.",
      desc: "OpenAI 推出的轻量多智能体 SDK，用少量抽象描述智能体、任务交接与护栏机制，支持追踪调试与多家模型，适合快速搭建结构清晰的智能体工作流。"
    },
    "google/adk-python": {
      category: "agent", lang: "Python", stars: 10800, updated: "2026-12-16T02:47:00+08:00",
      tags: ["谷歌", "开发套件", "多工具"],
      descEn: "An open-source, code-first Python toolkit for building AI agents.",
      desc: "Google 开源的代码优先智能体开发套件，提供多智能体层级、工具生态与评估能力，和 Gemini 及 Vertex AI 衔接顺畅，也支持接入其他模型。"
    },
    "huggingface/smolagents": {
      category: "agent", lang: "Python", stars: 24500, updated: "2026-12-16T06:45:00+08:00",
      tags: ["极简", "代码智能体", "轻量"],
      descEn: "Smol personal AI agents that think in code.",
      desc: "Hugging Face 推出的极简智能体库，让模型用写代码的方式调用搜索、浏览与工具完成任务，核心代码只有几千行，可读性强，适合快速二次开发。"
    },
    "comfyanonymous/ComfyUI": {
      category: "multimodal", lang: "Python", stars: 98500, updated: "2026-12-17T09:17:00+08:00",
      tags: ["节点工作流", "图像生成", "扩散模型"],
      descEn: "The most powerful and modular visual AI engine and application.",
      desc: "最受欢迎的节点式 AI 绘图工作台，把模型加载、采样、控制网与后处理拆成可自由连线的工作流，新模型通常第一时间获得支持，社区插件生态极其丰富。"
    },
    "Wan-Video/Wan2.2": {
      category: "multimodal", lang: "Python", stars: 24600, updated: "2026-12-16T13:25:00+08:00",
      tags: ["视频生成", "文生视频", "开源模型"],
      descEn: "Wan: Open and advanced large-scale video generative models.",
      desc: "阿里通义万相开源的视频生成模型，支持文生视频、图生视频与首尾帧控制，新版本引入混合专家架构，画面质感与运动连贯性进一步提升，消费级显卡也能跑。"
    },
    "index-tts/index-tts": {
      category: "multimodal", lang: "Python", stars: 23800, updated: "2026-12-17T06:36:00+08:00",
      tags: ["零样本", "语音克隆", "中文"],
      descEn: "An open-source text-to-speech system capable of zero-shot voice cloning.",
      desc: "开源的零样本语音合成模型，只需几秒参考音频就能克隆音色与说话风格，中文自然度高、韵律稳定，适合有声书、视频旁白与数字人配音等场景。"
    },
    "RVC-Boss/GPT-SoVITS": {
      category: "multimodal", lang: "Python", stars: 49500, updated: "2026-12-16T05:32:00+08:00",
      tags: ["语音克隆", "少样本", "配音"],
      descEn: "1 min voice data can also be used to train a good TTS model!",
      desc: "开箱即用的少样本语音克隆工具，几分钟录音就能训练出音色自然的中文或英文语音模型，自带网页界面与推理集成，适合配音、有声书与短视频制作。"
    },
    "fishaudio/fish-speech": {
      category: "multimodal", lang: "Python", stars: 27200, updated: "2026-12-16T21:06:00+08:00",
      tags: ["文本转语音", "多语言", "语音克隆"],
      descEn: "SOTA Open Source TTS.",
      desc: "高质量的开源文本转语音项目，支持多语言、音色克隆与情绪表达，音质接近商用水平，提供可自行部署的推理服务，适合播客、有声书与视频配音。"
    },
    "QwenLM/Qwen2.5-VL": {
      category: "multimodal", lang: "Python", stars: 15200, updated: "2026-12-16T06:51:00+08:00",
      tags: ["视觉语言", "视频理解", "通义"],
      descEn: "Qwen2.5-VL is the multimodal large language model series developed by Qwen team.",
      desc: "通义千问开源的视觉语言模型，能看懂图片、图表、视频并定位屏幕上的元素，支持长文档与长视频理解，适合文档问答、界面理解与多模态应用。"
    },
    "KwaiVGI/LivePortrait": {
      category: "multimodal", lang: "Python", stars: 16800, updated: "2026-12-17T08:56:00+08:00",
      tags: ["人像动画", "表情迁移", "数字人"],
      descEn: "Bring portraits to life!",
      desc: "快手开源的人像动态化工具，把一段驱动视频的表情、眼神与头部姿态迁移到单张静态照片上，细节自然、伪影少，适合制作数字人与短视频素材。"
    },
    "OpenGVLab/InternVL": {
      category: "multimodal", lang: "Python", stars: 9800, updated: "2026-12-17T07:11:00+08:00",
      tags: ["视觉大模型", "图文理解", "开源权重"],
      descEn: "InternVL is a series of open-source multimodal large language models.",
      desc: "上海人工智能实验室开源的视觉语言大模型，提供从端侧到百亿参数的全系列权重，图文理解与文档识别表现均衡，适合研究验证与工业场景落地。"
    },
    "Lightricks/LTX-Video": {
      category: "multimodal", lang: "Python", stars: 12500, updated: "2026-12-17T07:55:00+08:00",
      tags: ["视频生成", "图生视频", "高效推理"],
      descEn: "Official repo for LTX-Video: A real-time video generation model.",
      desc: "主打速度与效率的开源视频生成模型，能在普通显卡上快速产出连贯短视频，支持图生视频与关键帧条件控制，适合创意短片与广告素材预演。"
    },
    "ace-step/ACE-Step": {
      category: "multimodal", lang: "Python", stars: 26800, updated: "2026-12-16T04:13:00+08:00",
      tags: ["音乐生成", "快速推理", "多语种"],
      descEn: "ACE-Step: A Step Towards Music Generation Foundation Model.",
      desc: "开源的音乐生成基础模型，支持中英文等多语种歌词与多种曲风，几秒内就能生成完整歌曲，训练与推理代码开放，适合做配乐与音乐创作实验。"
    },
    "Tencent-Hunyuan/HunyuanVideo": {
      category: "multimodal", lang: "Python", stars: 11200, updated: "2026-12-16T04:47:00+08:00",
      tags: ["文生视频", "开源模型", "腾讯"],
      descEn: "A systematic framework for large video generative models.",
      desc: "腾讯混元开源的大视频生成模型，参数量与画质对标闭源产品，支持文生视频与图生视频，配套完整的推理代码与权重，适合研究与二次开发。"
    },
    "hexgrad/kokoro": {
      category: "multimodal", lang: "Python", stars: 36500, updated: "2026-12-16T06:57:00+08:00",
      tags: ["文本转语音", "轻量", "高效"],
      descEn: "Kokoro is a frontier TTS model for its size.",
      desc: "以轻量著称的开源文本转语音模型，参数量小、推理快，却在英文与多语种朗读上保持自然听感，适合在本地或边缘设备批量生成配音。"
    },
    "OpenTalker/SadTalker": {
      category: "multimodal", lang: "Python", stars: 13800, updated: "2026-12-16T10:15:00+08:00",
      tags: ["说话头", "音频驱动", "视频合成"],
      descEn: "Making anyone talk, sing, or act.",
      desc: "开源的音频驱动说话头生成工具，输入一张人像和一段语音即可生成口型同步的说话视频，内置多种模型与增强选项，适合虚拟主播与课程视频制作。"
    },
    "hacksider/Deep-Live-Cam": {
      category: "multimodal", lang: "Python", stars: 79000, updated: "2026-12-16T05:53:00+08:00",
      tags: ["实时换脸", "一键启动", "视频处理"],
      descEn: "Real time face swap and one-click video deepfake with only a single image.",
      desc: "单张照片即可实时换脸的开源工具，带图形界面，支持摄像头直播与视频处理，常被用于影视特效与内容创作；使用时需注意肖像授权与合规边界。"
    },
    "invoke-ai/InvokeAI": {
      category: "multimodal", lang: "Python", stars: 25800, updated: "2026-12-17T06:33:00+08:00",
      tags: ["图像生成", "统一画布", "专业创作"],
      descEn: "Invoke is a leading creative engine for Stable Diffusion models.",
      desc: "面向专业创作者的本地 AI 图像生成平台，把生图、重绘、放大与分区控制放在同一个画布上，界面比节点式工具更直观，支持团队统一管理模型资产。"
    },
    "genmoai/mochi": {
      category: "multimodal", lang: "Python", stars: 9200, updated: "2026-12-16T17:15:00+08:00",
      tags: ["文生视频", "高压缩", "原创模型"],
      descEn: "Mochi-Mochi is the first open sourced large-scale video generation model.",
      desc: "Genmo 开源的文生视频模型，采用非对称扩散结构与高压缩变分自编码器，无需闭源数据也能生成动作自然、构图灵活的短视频，推理门槛较低。"
    },
    "danielgatis/rembg": {
      category: "multimodal", lang: "Python", stars: 22000, updated: "2026-12-17T05:23:00+08:00",
      tags: ["一键抠图", "批量处理", "命令行"],
      descEn: "Rembg is a tool to remove images background.",
      desc: "开箱即用的开源抠图工具，命令行或几行 Python 就能去除图片背景，支持批量处理与多种分割模型切换，适合电商素材、头像与设计工作流。"
    },
    "AUTOMATIC1111/stable-diffusion-webui": {
      category: "multimodal", lang: "Python", stars: 158000, updated: "2026-12-17T03:21:00+08:00",
      tags: ["图像生成", "插件生态", "本地部署"],
      descEn: "Stable Diffusion web UI.",
      desc: "最经典的本地稳定扩散 WebUI，把文生图、图生图、局部重绘与插件生态装进浏览器界面，至今仍是大量 AI 绘画工作流与教程的起点。"
    },
    "TMElyralab/MuseTalk": {
      category: "multimodal", lang: "Python", stars: 6200, updated: "2026-12-17T06:08:00+08:00",
      tags: ["实时数字人", "口型同步", "高清"],
      descEn: "MuseTalk: Real-Time High Quality Lip Synchronization Model.",
      desc: "腾讯音乐开源的实时数字人项目，支持高质量口型同步与人脸区域编辑，可在消费级显卡上实时推理，适合直播数字人与口播视频批量生产。"
    },
    "Stability-AI/generative-models": {
      category: "multimodal", lang: "Python", stars: 26500, updated: "2026-12-17T06:45:00+08:00",
      tags: ["图像视频", "稳定扩散", "官方实现"],
      descEn: "Generative Models by Stability AI.",
      desc: "Stability AI 官方模型仓库，包含新一代稳定扩散图像模型与视频生成模型的训练推理代码，是跟进官方能力与权重细节的第一手来源。"
    },
    "open-webui/open-webui": {
      category: "productivity", lang: "JavaScript", stars: 115000, updated: "2026-12-16T02:26:00+08:00",
      tags: ["聊天界面", "自托管", "多模型"],
      descEn: "User-friendly AI Interface (Supports Ollama, OpenAI API, ...).",
      desc: "功能完整的自托管 AI 聊天界面，支持 Ollama 与 OpenAI 兼容接口、知识库检索、多用户权限和插件，界面现代清爽，是私有部署大模型时的常用前端。"
    },
    "microsoft/markitdown": {
      category: "productivity", lang: "Python", stars: 83500, updated: "2026-12-16T16:50:00+08:00",
      tags: ["文档转换", "Markdown", "预处理"],
      descEn: "Python tool for converting files and office documents to Markdown.",
      desc: "微软开源的文档转 Markdown 工具，一条命令就能把 PDF、Word、PPT、Excel、图片与网页转成结构化文本，是给大模型准备资料时最常用的预处理利器。"
    },
    "lobehub/lobe-chat": {
      category: "productivity", lang: "TypeScript", stars: 72500, updated: "2026-12-16T15:49:00+08:00",
      tags: ["聊天客户端", "多模型", "插件生态"],
      descEn: "An open-source, modern design AI chat framework.",
      desc: "现代设计风格的开源 AI 聊天与办公助手，集成多家模型服务商，支持智能体市场、知识库、文件理解与丰富的插件生态，桌面端与网页端体验保持一致。"
    },
    "CherryHQ/cherry-studio": {
      category: "productivity", lang: "TypeScript", stars: 38500, updated: "2026-12-17T02:58:00+08:00",
      tags: ["桌面客户端", "多模型", "知识库"],
      descEn: "Cherry Studio is a desktop client that supports multiple LLM providers.",
      desc: "跨平台 AI 桌面客户端，聚合主流云端与本地模型，内置助手、翻译、写作、知识库和 MCP 支持，界面清爽，适合把大模型能力接入日常办公桌面。"
    },
    "ChatGPTNextWeb/NextChat": {
      category: "productivity", lang: "TypeScript", stars: 86000, updated: "2026-12-17T00:25:00+08:00",
      tags: ["轻客户端", "跨平台", "提示词"],
      descEn: "Light and Fast AI Assistant. Support: Web | iOS | MacOS | Android | Linux | Windows.",
      desc: "轻量、快速、可自部署的跨平台 AI 助手，支持网页、手机与桌面端，内置丰富的提示词与模型接入配置，适合个人快速搭建专属聊天客户端。"
    },
    "docling-project/docling": {
      category: "productivity", lang: "Python", stars: 36500, updated: "2026-12-16T03:26:00+08:00",
      tags: ["文档解析", "PDF 转结构", "办公文档"],
      descEn: "Get your documents ready for gen AI.",
      desc: "IBM 开源的高精度文档解析库，能把 PDF、Word、PPT、图片等办公文件转成结构化 Markdown 与 JSON，保留版面与表格信息，是文档智能流水线的常用入口。"
    },
    "danny-avila/LibreChat": {
      category: "productivity", lang: "TypeScript", stars: 29500, updated: "2026-12-17T05:53:00+08:00",
      tags: ["多用户", "自托管", "团队共享"],
      descEn: "Enhanced ChatGPT Clone: Features Agents, DeepSeek, and more.",
      desc: "可自托管的多用户 AI 聊天平台，支持多模型切换、助手预设、代码解释器与团队共享，界面体验接近商业产品，适合企业搭建内部统一入口。"
    },
    "chatboxai/chatbox": {
      category: "productivity", lang: "TypeScript", stars: 41000, updated: "2026-12-16T07:14:00+08:00",
      tags: ["多平台", "本地数据", "提示词"],
      descEn: "User-friendly Desktop Client App for AI Models/LLMs.",
      desc: "轻量的多平台 AI 客户端，支持云端模型与本地模型，对话数据保存在本机，内置提示词库与文档问答，适合个人用户做日常问答与写作辅助。"
    },
    "janhq/jan": {
      category: "productivity", lang: "TypeScript", stars: 30500, updated: "2026-12-16T03:40:00+08:00",
      tags: ["离线运行", "本地模型", "桌面端"],
      descEn: "Jan is an open source alternative to ChatGPT that runs 100% offline on your computer.",
      desc: "完全离线的桌面 AI 助手，内置模型下载与本地推理，断网也能对话，聊天记录与文件都留在自己电脑里，适合注重隐私的个人与团队使用。"
    },
    "PaddlePaddle/PaddleOCR": {
      category: "productivity", lang: "Python", stars: 56000, updated: "2026-12-16T21:38:00+08:00",
      tags: ["文字识别", "文档解析", "轻量"],
      descEn: "Awesome multilingual OCR and document parsing toolkit.",
      desc: "轻量且成熟的开源文字识别工具包，支持八十多种语言识别、版面分析与表格还原，模型体积小、部署简单，常被作为文档数字化与知识库的解析底座。"
    },
    "reorproject/reor": {
      category: "productivity", lang: "TypeScript", stars: 8500, updated: "2026-12-17T09:19:00+08:00",
      tags: ["本地笔记", "语义检索", "隐私优先"],
      descEn: "Private & local AI personal knowledge management app.",
      desc: "本地优先的 AI 笔记与知识管理应用，所有内容以 Markdown 存在本机，自动建立向量索引并关联相关笔记，可用本地模型做问答与写作，隐私友好。"
    },
    "oobabooga/text-generation-webui": {
      category: "productivity", lang: "Python", stars: 44500, updated: "2026-12-16T22:39:00+08:00",
      tags: ["本地模型", "Web 界面", "多后端"],
      descEn: "A Gradio web UI for Large Language Models with support for multiple inference backends.",
      desc: "老牌的本地大模型 Web 界面，支持多种推理后端、角色扮演与训练扩展，一条命令即可在浏览器里加载各种开源模型，玩家和研究者都很熟悉。"
    },
    "nanobrowser/nanobrowser": {
      category: "productivity", lang: "TypeScript", stars: 10500, updated: "2026-12-16T09:09:00+08:00",
      tags: ["浏览器扩展", "自动化", "可配置"],
      descEn: "Chrome extension for AI-powered web automation.",
      desc: "开源的浏览器 AI 自动化扩展，在侧边栏中用多个智能体理解页面并执行点击、填表与信息收集，模型密钥由自己掌握，定位为轻量的浏览器智能体替代。"
    },
    "enricoros/big-AGI": {
      category: "productivity", lang: "TypeScript", stars: 7800, updated: "2026-12-16T10:44:00+08:00",
      tags: ["AI 工作台", "多模型", "高级功能"],
      descEn: "AI suite powered by state-of-the-art models.",
      desc: "功能全面的 AI 工作台，集成聊天、文献问答、绘像、推理模型切换与提示词设计等模块，可接入多家模型并以可自托管方式部署，适合重度个人用户。"
    },
    "Byaidu/PDFMathTranslate": {
      category: "productivity", lang: "Python", stars: 23500, updated: "2026-12-17T08:17:00+08:00",
      tags: ["论文翻译", "双语对照", "版式保留"],
      descEn: "PDF scientific paper translation with preserved layouts.",
      desc: "面向科研 PDF 的翻译工具，能把论文翻译成中文并保留原有公式、图表与排版，生成双语对照文件，支持命令行、网页界面与多种翻译模型。"
    },
    "toeverything/AFFiNE": {
      category: "productivity", lang: "TypeScript", stars: 56000, updated: "2026-12-16T14:40:00+08:00",
      tags: ["知识库", "白板与文档", "本地优先"],
      descEn: "There can be more than Notion and Miro. AFFiNE is a next-gen knowledge base.",
      desc: "把文档、白板与表格融为一体的知识工作台，本地优先、支持协作与 AI 辅助写作整理，界面设计克制，适合团队沉淀项目资料与会议记录。"
    },
    "siyuan-note/siyuan": {
      category: "productivity", lang: "TypeScript", stars: 32500, updated: "2026-12-17T04:12:00+08:00",
      tags: ["双链笔记", "本地存储", "私有化"],
      descEn: "A privacy-first, self-hosted, fully open source personal knowledge management software.",
      desc: "隐私优先的开源个人知识管理软件，基于本地 Markdown 与块级双链，支持私有化部署与 AI 辅助整理，插件生态活跃，适合长期积累个人资料库。"
    },
    "activepieces/activepieces": {
      category: "productivity", lang: "TypeScript", stars: 16500, updated: "2026-12-16T06:08:00+08:00",
      tags: ["工作流自动化", "开源自托管", "AI 节点"],
      descEn: "AI Agents & MCPs & AI Workflow Automation.",
      desc: "开源的自动化工作流平台，用触发器与积木式步骤连接数百种应用，内置 AI 与 MCP 节点，定位为可自托管的 Zapier 替代品，适合办公流程自动化。"
    },
    "OpenAdaptAI/OpenAdapt": {
      category: "productivity", lang: "Python", stars: 9200, updated: "2026-12-16T09:54:00+08:00",
      tags: ["流程录制", "桌面自动化", "模仿学习"],
      descEn: "AI-First Process Automation with LLMs.",
      desc: "把大模型接入桌面流程自动化的开源项目，先录制鼠标键盘与屏幕操作，再生成可复用、可泛化的自动化流程，适合研究办公重复劳动如何交给 AI。"
    },
    "miurla/morphic": {
      category: "productivity", lang: "TypeScript", stars: 10200, updated: "2026-12-17T04:30:00+08:00",
      tags: ["AI 搜索", "生成式界面", "问答引擎"],
      descEn: "A search engine with generative UI.",
      desc: "开源的 AI 问答与搜索应用，把联网检索结果整理成带引用来源的回答，并用生成式界面呈现图表、追问与相关资源，适合想要自建问答入口的开发者。"
    },
    "google-gemini/gemini-cli": {
      category: "devtools", lang: "TypeScript", stars: 79500, updated: "2026-12-16T04:29:00+08:00",
      tags: ["终端助手", "MCP 扩展", "开源"],
      descEn: "An open-source AI agent that brings the power of Gemini directly into your terminal.",
      desc: "Google 开源的终端 AI 编程助手，能读取项目代码、生成改动并执行命令，支持超长上下文与 MCP 扩展，个人账号即可免费使用，上手门槛很低。"
    },
    "sst/opencode": {
      category: "devtools", lang: "TypeScript", stars: 33500, updated: "2026-12-16T02:40:00+08:00",
      tags: ["终端", "TUI", "模型无关"],
      descEn: "The open source coding agent.",
      desc: "界面精致的开源终端编程智能体，核心用 Go 编写，模型供应商可以自由切换，支持客户端与服务端分离，给喜欢命令行的开发者带来流畅的结对编程体验。"
    },
    "upstash/context7": {
      category: "devtools", lang: "TypeScript", stars: 39200, updated: "2026-12-17T06:17:00+08:00",
      tags: ["MCP", "文档检索", "开发文档"],
      descEn: "Context7 MCP - Up-to-date Code Docs For Any Prompt.",
      desc: "为编程助手实时提供最新文档的 MCP 服务，把过时的模型记忆换成按版本检索的官方文档与代码示例，明显减少依赖版本不匹配导致的低级错误。"
    },
    "mendableai/firecrawl": {
      category: "devtools", lang: "TypeScript", stars: 46200, updated: "2026-12-17T01:49:00+08:00",
      tags: ["网页抓取", "数据采集", "转 Markdown"],
      descEn: "The web data API for AI - turn websites into LLM-ready data.",
      desc: "面向 AI 应用的网页抓取与转换服务，能把整站页面转成干净的 Markdown 或结构化数据，自动处理动态渲染与反爬限制，是给大模型补充网页资料的常用工具。"
    },
    "cline/cline": {
      category: "devtools", lang: "TypeScript", stars: 55500, updated: "2026-12-16T13:06:00+08:00",
      tags: ["VS Code 插件", "编程智能体", "自动改代码"],
      descEn: "Autonomous coding agent right in your IDE.",
      desc: "VS Code 里的开源编程智能体，能读文件、改代码、跑终端并调用浏览器，每一步操作都需你确认，支持多家模型与 MCP 工具，适合接手遗留项目。"
    },
    "openai/codex": {
      category: "devtools", lang: "Rust", stars: 39500, updated: "2026-12-16T13:49:00+08:00",
      tags: ["终端编码代理", "开源 CLI", "沙箱"],
      descEn: "Lightweight coding agent that runs in your terminal.",
      desc: "OpenAI 开源的终端编码代理，用 Rust 编写，能在本地沙箱里读取仓库、修改代码并运行测试，支持多种审批模式与 MCP 扩展，适合命令行工作流。"
    },
    "anthropics/claude-code": {
      category: "devtools", lang: "TypeScript", stars: 36500, updated: "2026-12-17T04:38:00+08:00",
      tags: ["终端助手", "项目理解", "开发者工具"],
      descEn: "Claude Code is an agentic coding tool that lives in your terminal.",
      desc: "Anthropic 终端编程智能体的公开仓库，主要承载问题追踪与版本说明；配套命令行工具能理解整个代码库、直接修改文件并执行命令，是终端编码代理热潮的推动者。"
    },
    "Aider-AI/aider": {
      category: "devtools", lang: "Python", stars: 40000, updated: "2026-12-16T16:21:00+08:00",
      tags: ["结对编程", "Git 集成", "命令行"],
      descEn: "aider is AI pair programming in your terminal.",
      desc: "老牌的命令行 AI 结对编程工具，直接修改你本地仓库并用 Git 自动提交每次改动，对大型项目的代码地图理解到位，适合重视版本记录的工程师。"
    },
    "modelcontextprotocol/servers": {
      category: "devtools", lang: "TypeScript", stars: 72500, updated: "2026-12-17T05:00:00+08:00",
      tags: ["MCP", "官方服务器", "工具接入"],
      descEn: "Model Context Protocol Servers.",
      desc: "MCP 官方维护的工具服务器合集，提供文件系统、Git、数据库、网页抓取等现成能力，让各类 AI 客户端用统一协议接入外部工具与数据源。"
    },
    "github/github-mcp-server": {
      category: "devtools", lang: "Go", stars: 19500, updated: "2026-12-17T00:33:00+08:00",
      tags: ["GitHub 官方", "MCP", "仓库操作"],
      descEn: "GitHub's official MCP Server.",
      desc: "GitHub 官方开源的 MCP 服务器，让 AI 助手用自然语言读写仓库、管理议题与拉取请求、检索代码，把 GitHub 工作流直接接入各类智能体客户端。"
    },
    "RooCodeInc/Roo-Code": {
      category: "devtools", lang: "TypeScript", stars: 21000, updated: "2026-12-16T07:37:00+08:00",
      tags: ["VS Code", "多模式", "团队协作"],
      descEn: "Roo Code gives you a whole team of AI developers right in your editor.",
      desc: "从 Cline 分叉而来的 VS Code 编程智能体，提供架构、编码、调试等多种模式与自定义角色，可编排多步任务并支持本地模型，适合团队定制流程。"
    },
    "microsoft/playwright-mcp": {
      category: "devtools", lang: "TypeScript", stars: 18500, updated: "2026-12-16T04:19:00+08:00",
      tags: ["浏览器自动化", "MCP", "微软"],
      descEn: "Playwright MCP server.",
      desc: "微软基于 Playwright 打造的 MCP 服务器，让大模型通过可访问性树理解并操作真实浏览器页面，完成点击、填表、截图与断言，适合网页测试与自动化。"
    },
    "TabbyML/tabby": {
      category: "devtools", lang: "Rust", stars: 32500, updated: "2026-12-16T10:51:00+08:00",
      tags: ["自托管", "代码补全", "开源"],
      descEn: "Self-hosted AI coding assistant.",
      desc: "可自托管的开源代码补全与编程助手，用 Rust 编写、资源占用低，支持私有部署与团队知识检索，适合对代码安全有要求的企业搭建内部 Copilot。"
    },
    "continuedev/continue": {
      category: "devtools", lang: "TypeScript", stars: 28500, updated: "2026-12-17T01:21:00+08:00",
      tags: ["IDE 插件", "开源", "可定制"],
      descEn: "Create, share, and use custom AI code assistants with our open-source IDE extensions.",
      desc: "开源的 IDE 编程助手扩展，支持 VS Code 与 JetBrains，可在聊天、自动补全与编辑模式间切换，模型与上下文源均可自选，适合想掌控工具链的开发者。"
    },
    "stackblitz/bolt.new": {
      category: "devtools", lang: "TypeScript", stars: 18500, updated: "2026-12-16T03:25:00+08:00",
      tags: ["网页 IDE", "一句话建站", "全栈"],
      descEn: "Prompt, run, edit, and deploy full-stack web apps.",
      desc: "在浏览器里用一句话生成并运行全栈 Web 应用的 AI 开发环境，自动安装依赖、实时预览并一键部署，适合快速做产品原型与验证想法。"
    },
    "musistudio/claude-code-router": {
      category: "devtools", lang: "JavaScript", stars: 16500, updated: "2026-12-16T12:14:00+08:00",
      tags: ["模型路由", "Claude Code", "代理"],
      descEn: "Use Claude Code as the foundation for coding infrastructure, allowing you to decide how to interact with the model.",
      desc: "给 Claude Code 加一层模型路由的开源代理工具，可以按任务类型把请求分发给不同厂商的模型，也能挂载本地模型，方便在成本、速度与效果之间做取舍。"
    },
    "unclecode/crawl4ai": {
      category: "devtools", lang: "Python", stars: 54000, updated: "2026-12-16T20:27:00+08:00",
      tags: ["异步爬虫", "LLM 友好", "开源"],
      descEn: "Crawl4AI: Open-source LLM Friendly Web Crawler & Scraper.",
      desc: "专为大模型设计的开源异步爬虫，一行调用就能把网页变成适合检索的 Markdown，支持去重、分块与结构化提取，适合自建网页知识库与数据采集。"
    },
    "princeton-nlp/SWE-agent": {
      category: "devtools", lang: "Python", stars: 18500, updated: "2026-12-16T19:57:00+08:00",
      tags: ["修复缺陷", "基准测试", "研究"],
      descEn: "SWE-agent takes a GitHub issue and tries to automatically fix it.",
      desc: "普林斯顿提出的开源软件工程智能体，用看代码、改文件、跑测试的循环解决真实仓库里的问题，在软件工程基准上成绩亮眼，常被用于研究与二次开发。"
    },
    "e2b-dev/E2B": {
      category: "devtools", lang: "TypeScript", stars: 10500, updated: "2026-12-16T06:12:00+08:00",
      tags: ["安全沙箱", "代码执行", "智能体基础设施"],
      descEn: "Secure open source cloud runtime for AI apps & AI agents.",
      desc: "为 AI 应用与智能体提供安全沙箱的开源运行时，几秒内启动隔离环境执行模型生成的代码，支持文件与网络控制，是构建代码解释器与编程代理的底座。"
    },
    "stitionai/devika": {
      category: "devtools", lang: "Python", stars: 18500, updated: "2026-12-16T03:31:00+08:00",
      tags: ["AI 工程师", "需求到代码", "开源"],
      descEn: "Devika is an Agentic AI Software Engineer.",
      desc: "开源的 AI 软件工程师，能理解高层需求并自行规划、编写代码、检索资料与调试，被视为早期 Devin 的开源替代，适合观察端到端编程智能体的雏形。"
    },
    "ollama/ollama": {
      category: "inference", lang: "Go", stars: 152000, updated: "2026-12-16T12:42:00+08:00",
      tags: ["本地运行", "一键部署", "模型库"],
      descEn: "Get up and running with large language models.",
      desc: "让本地跑大模型变得像安装 App 一样简单的工具，一条命令就能下载并运行 Llama、Qwen、DeepSeek 等开源模型，提供兼容 OpenAI 的接口，是私有化入门首选。"
    },
    "unslothai/unsloth": {
      category: "inference", lang: "Python", stars: 46500, updated: "2026-12-16T21:06:00+08:00",
      tags: ["微调", "省显存", "QLoRA"],
      descEn: "Finetune LLMs on your laptop at 2x speed with 70% less memory.",
      desc: "主打高效微调的开源框架，让单张消费级显卡也能跑通大模型的 QLoRA 与全参数微调，训练速度比传统方案快数倍、显存占用大幅降低，笔记本也能上手。"
    },
    "vllm-project/vllm": {
      category: "inference", lang: "Python", stars: 59500, updated: "2026-12-16T03:44:00+08:00",
      tags: ["高吞吐", "服务部署", "PagedAttention"],
      descEn: "A high-throughput and memory-efficient inference and serving engine for LLMs.",
      desc: "高吞吐的开源大模型推理与服务框架，用 PagedAttention 管理显存并支持连续批处理，兼容 OpenAI 接口，是线上部署开源模型时的事实标准之一。"
    },
    "hiyouga/LLaMA-Factory": {
      category: "inference", lang: "Python", stars: 53500, updated: "2026-12-16T21:38:00+08:00",
      tags: ["微调平台", "多模型", "中文文档"],
      descEn: "Unified Efficient Fine-Tuning of 100+ LLMs & VLMs.",
      desc: "统一易用的大模型微调平台，支持上百种模型与 LoRA、全量、偏好对齐等训练方式，提供网页界面和分布式训练，中文文档完善，国内外团队都用得很多。"
    },
    "exo-explore/exo": {
      category: "inference", lang: "Python", stars: 29800, updated: "2026-12-16T12:58:00+08:00",
      tags: ["分布式推理", "家用设备", "集群"],
      descEn: "Run your own AI cluster at home with everyday devices.",
      desc: "把家里的笔记本、旧手机和台式机组成分布式推理集群的工具，按设备算力自动切分模型，显存不够也能合起来跑更大的模型，概念很酷、社区非常活跃。"
    },
    "ggml-org/llama.cpp": {
      category: "inference", lang: "C++", stars: 89000, updated: "2026-12-16T15:06:00+08:00",
      tags: ["C++ 推理", "量化", "端侧"],
      descEn: "LLM inference in C/C++.",
      desc: "用纯 C/C++ 实现的大模型推理引擎，支持多种量化格式，在笔记本、树莓派甚至手机上都能跑模型，是整个本地推理生态的基石，更新迭代非常快。"
    },
    "sgl-project/sglang": {
      category: "inference", lang: "Python", stars: 21500, updated: "2026-12-16T07:02:00+08:00",
      tags: ["高性能", "前缀缓存", "结构化输出"],
      descEn: "SGLang is a fast serving framework for large language models and vision language models.",
      desc: "高性能大模型推理框架，主打前缀缓存与结构化输出加速，在多项基准上吞吐领先，适合部署聊天、代码以及智能体类的高并发在线服务。"
    },
    "microsoft/BitNet": {
      category: "inference", lang: "C++", stars: 19500, updated: "2026-12-16T13:35:00+08:00",
      tags: ["1 比特模型", "CPU 推理", "边缘设备"],
      descEn: "Official inference framework for 1-bit LLMs.",
      desc: "微软开源的 1 比特大模型推理框架，用三值权重架构在普通 CPU 上运行十亿级模型，能耗低、内存占用小，适合边缘设备与低功耗场景的探索。"
    },
    "songquanpeng/one-api": {
      category: "inference", lang: "Go", stars: 30500, updated: "2026-12-16T04:23:00+08:00",
      tags: ["接口网关", "密钥管理", "多渠道"],
      descEn: "An OpenAI key management & redistribution system with support for multiple LLM providers.",
      desc: "开源的模型接口管理与分发网关，用一个地址统一接入多家模型供应商，支持密钥轮询、额度控制与用量统计，适合团队共享与成本核算。"
    },
    "QwenLM/Qwen3": {
      category: "inference", lang: "Python", stars: 31500, updated: "2026-12-16T03:41:00+08:00",
      tags: ["开源模型", "混合思考", "通义"],
      descEn: "Qwen3 is the large language model series developed by Qwen team, Alibaba Cloud.",
      desc: "通义千问开源的新一代大语言模型系列，覆盖密集与混合专家架构，支持思考与非思考模式切换以及一百多种语言，权重开放且部署工具链完整。"
    },
    "deepseek-ai/DeepSeek-V3": {
      category: "inference", lang: "Python", stars: 102000, updated: "2026-12-16T18:03:00+08:00",
      tags: ["开源权重", "混合专家", "高效训练"],
      descEn: "DeepSeek-V3: A Strong, Efficient, and Open-Source Mixture-of-Experts Language Model.",
      desc: "DeepSeek 开源的大规模混合专家模型，以较低训练成本达到前沿水平并公开权重与技术报告，推理代码轻量，是研究高效训练与推理的重要参考。"
    },
    "ggml-org/whisper.cpp": {
      category: "inference", lang: "C++", stars: 44000, updated: "2026-12-17T02:08:00+08:00",
      tags: ["语音识别", "C++ 推理", "本地部署"],
      descEn: "Port of OpenAI's Whisper model in C/C++.",
      desc: "把开源语音识别模型移植到 C/C++ 的推理项目，无需显卡和 Python 环境即可在本地转写音频，支持多语言、时间戳与流式输入，端侧应用很受欢迎。"
    },
    "NVIDIA/TensorRT-LLM": {
      category: "inference", lang: "Python", stars: 12200, updated: "2026-12-17T05:44:00+08:00",
      tags: ["英伟达", "极致加速", "服务部署"],
      descEn: "TensorRT-LLM provides users with an easy-to-use Python API to define Large Language Models.",
      desc: "英伟达的大模型推理加速库，针对自家显卡做内核融合、量化与批处理优化，提供易用的 Python 接口与预置模型配方，适合追求极致吞吐的线上部署。"
    },
    "huggingface/peft": {
      category: "inference", lang: "Python", stars: 19500, updated: "2026-12-17T00:19:00+08:00",
      tags: ["参数高效微调", "LoRA", "生态"],
      descEn: "PEFT: State-of-the-art Parameter-Efficient Fine-Tuning.",
      desc: "Hugging Face 的参数高效微调库，统一实现 LoRA、QLoRA 与适配器等方法，和主流训练框架无缝衔接，显存不够也能在一张卡上微调大模型。"
    },
    "karpathy/llm.c": {
      category: "inference", lang: "C", stars: 26500, updated: "2026-12-16T17:35:00+08:00",
      tags: ["纯 C 实现", "训练推理", "教学"],
      descEn: "LLM training in simple, raw C/CUDA.",
      desc: "Andrej Karpathy 用纯 C 与 CUDA 手写的大模型训练与推理代码，不依赖重型框架，千余行代码就能跑通完整流程，是理解底层算子的硬核教材。"
    },
    "microsoft/onnxruntime": {
      category: "inference", lang: "C++", stars: 18500, updated: "2026-12-16T15:23:00+08:00",
      tags: ["跨平台", "推理引擎", "ONNX"],
      descEn: "ONNX Runtime: cross-platform, high performance ML inferencing and training accelerator.",
      desc: "微软开源的跨平台机器学习推理引擎，支持 ONNX 模型在服务器、桌面与移动端运行，兼容多种硬件加速后端，是部署传统模型与小模型推理的通用底座。"
    },
    "openvinotoolkit/openvino": {
      category: "inference", lang: "C++", stars: 8600, updated: "2026-12-16T11:59:00+08:00",
      tags: ["英特尔", "跨硬件", "模型优化"],
      descEn: "OpenVINO is an open-source toolkit for optimizing and deploying AI inference.",
      desc: "英特尔的推理优化与部署工具套件，把训练好的模型转换并压缩后高效运行在 CPU、核显与专用加速器上，覆盖模型转换、量化与运行时的完整链路。"
    },
    "Tencent/ncnn": {
      category: "inference", lang: "C++", stars: 21500, updated: "2026-12-16T23:32:00+08:00",
      tags: ["腾讯", "移动端推理", "轻量"],
      descEn: "ncnn is a high-performance neural network inference framework optimized for the mobile platform.",
      desc: "腾讯开源的移动端神经网络推理框架，无第三方依赖、启动快、包体小，针对手机端做了充分优化，常被用于在 App 里离线运行视觉与语音模型。"
    },
    "alibaba/MNN": {
      category: "inference", lang: "C++", stars: 11800, updated: "2026-12-16T10:09:00+08:00",
      tags: ["阿里", "端侧推理", "多平台"],
      descEn: "MNN is a blazing fast, lightweight deep learning framework.",
      desc: "阿里巴巴开源的轻量级深度学习推理引擎，覆盖移动端、桌面与嵌入式设备，支持大模型端侧运行与多种量化方案，提供了工具链与配套的对话应用。"
    },
    "NVIDIA/Megatron-LM": {
      category: "inference", lang: "Python", stars: 14200, updated: "2026-12-16T03:40:00+08:00",
      tags: ["分布式训练", "大模型", "英伟达"],
      descEn: "Ongoing research training transformer models at scale.",
      desc: "英伟达的大规模分布式训练框架，提供张量并行、流水并行与混合精度等核心组件，是训练百亿级以上模型的重要参考实现，也常被其他框架借鉴。"
    },
    "SillyTavern/SillyTavern": {
      category: "gaming", lang: "JavaScript", stars: 13800, updated: "2026-12-17T05:22:00+08:00",
      tags: ["角色扮演", "世界书", "本地模型"],
      descEn: "LLM Frontend for Power Users.",
      desc: "面向深度角色扮演的开源聊天前端，可接入多家云端模型与本地推理，支持角色卡、世界书、长期记忆与语音，社区生态活跃，适合玩互动叙事与文字冒险。"
    },
    "Genesis-Embodied-AI/Genesis": {
      category: "gaming", lang: "Python", stars: 28600, updated: "2026-12-16T16:28:00+08:00",
      tags: ["物理引擎", "具身智能", "高速仿真"],
      descEn: "A generative world for general-purpose robotics & embodied AI learning.",
      desc: "面向机器人与具身智能的通用物理仿真平台，运行速度比传统引擎快数十倍，支持刚体、柔体与流体，也可用于强化学习的交互式游戏与场景实验。"
    },
    "microsoft/TinyTroupe": {
      category: "gaming", lang: "Python", stars: 8200, updated: "2026-12-16T04:19:00+08:00",
      tags: ["角色模拟", "市场调研", "互动叙事"],
      descEn: "LLM-powered multiagent persona simulation for imagination enhancement.",
      desc: "微软开源的角色模拟沙盒，用大模型驱动具有性格与记忆的虚拟人物，可模拟用户访谈、头脑风暴与市场调研，也适合当作互动叙事和游戏原型工具。"
    },
    "elizaOS/eliza": {
      category: "gaming", lang: "TypeScript", stars: 18500, updated: "2026-12-16T19:43:00+08:00",
      tags: ["人格智能体", "社交平台", "插件"],
      descEn: "Autonomous agents for everyone.",
      desc: "用于创建人格化社交智能体的开源框架，可让 AI 角色在多平台持续发帖、回复与互动，插件化设计方便扩展记忆、图像与语音能力，适合虚拟主播与游戏角色。"
    },
    "joonspk-research/generative_agents": {
      category: "gaming", lang: "Python", stars: 19500, updated: "2026-12-16T20:16:00+08:00",
      tags: ["生成式智能体", "社会模拟", "小镇实验"],
      descEn: "Generative Agents: Interactive Simulacra of Human Behavior.",
      desc: "斯坦福生成式智能体论文的官方代码，二十五个由大模型驱动的虚拟居民在像素小镇里作息、社交与传话，观察记忆与反思如何催生涌现行为。"
    },
    "a16z-infra/ai-town": {
      category: "gaming", lang: "TypeScript", stars: 8500, updated: "2026-12-16T15:41:00+08:00",
      tags: ["虚拟小镇", "多人在线", "可部署"],
      descEn: "A deployable starter kit for building and customizing your own AI town.",
      desc: "可自行部署的 AI 小镇开源模板，一群由大模型驱动的居民在共享地图上自主活动、聊天与建立关系，代码结构清晰，适合当作互动社区与游戏原型底子。"
    },
    "MineDojo/Voyager": {
      category: "gaming", lang: "Python", stars: 6800, updated: "2026-12-17T03:33:00+08:00",
      tags: ["我的世界", "终身学习", "技能库"],
      descEn: "Voyager: An Open-Ended Embodied Agent with Large Language Models.",
      desc: "让大模型在《我的世界》里自主探索的开源智能体，通过不断写代码解锁科技树并把技能沉淀为可复用库，是游戏智能体与终身学习研究的经典案例。"
    },
    "BAAI-Agents/Cradle": {
      category: "gaming", lang: "Python", stars: 3400, updated: "2026-12-16T03:58:00+08:00",
      tags: ["游戏智能体", "屏幕理解", "通用控制"],
      descEn: "Cradle: Empowering Foundation Agents Towards General Computer Control.",
      desc: "北京智源开源的通用电脑控制智能体，能只看屏幕截图和键鼠操作就上手《荒野大镖客》等复杂游戏，展示了基础模型直接接管图形界面的可能性。"
    },
    "OpenBMB/AgentVerse": {
      category: "gaming", lang: "Python", stars: 4400, updated: "2026-12-16T03:52:00+08:00",
      tags: ["多智能体沙盒", "任务求解", "仿真"],
      descEn: "AgentVerse: A framework for building multi-agent systems.",
      desc: "开源的多智能体沙盒与任务求解框架，前者用多个角色模拟合作与博弈，后者按专家招募、决策与执行循环完成任务，适合做社会仿真与游戏 AI 实验。"
    },
    "google-deepmind/concordia": {
      category: "gaming", lang: "Python", stars: 2200, updated: "2026-12-16T09:09:00+08:00",
      tags: ["生成式社会模拟", "智能体", "研究库"],
      descEn: "A library for cooperative agent-based modelling with language models.",
      desc: "DeepMind 开源的生成式社会模拟研究库，用大模型驱动具备记忆与观点的智能体在虚拟场景中互动，支持多种游戏化任务，用于研究协作与决策行为。"
    },
    "Unity-Technologies/ml-agents": {
      category: "gaming", lang: "C#", stars: 18900, updated: "2026-12-16T14:35:00+08:00",
      tags: ["Unity", "强化学习", "游戏智能体"],
      descEn: "Unity Machine Learning Agents Toolkit.",
      desc: "Unity 官方的机器学习智能体工具包，让开发者在游戏与仿真环境中训练 NPC 或机器人策略，提供丰富的示例环境与 Python 训练接口，游戏团队用得很多。"
    },
    "google-deepmind/mujoco": {
      category: "gaming", lang: "C", stars: 11500, updated: "2026-12-16T18:09:00+08:00",
      tags: ["物理仿真", "机器人", "强化学习"],
      descEn: "Multi-Joint dynamics with Contact. A general purpose physics simulator.",
      desc: "DeepMind 开源的物理仿真引擎，精度高、速度快，广泛用于机器人控制与强化学习研究；配合环境接口就能让智能体在仿真里学走路、抓取与玩游戏。"
    },
    "PufferAI/PufferLib": {
      category: "gaming", lang: "Python", stars: 5200, updated: "2026-12-16T04:53:00+08:00",
      tags: ["高性能强化学习", "游戏环境", "训练库"],
      descEn: "PufferLib is a high-performance library for reinforcement learning.",
      desc: "高性能的开源强化学习库，把各类游戏与仿真环境封装成统一接口，训练吞吐显著高于参考实现，适合快速验证算法与参加游戏 AI 竞赛。"
    },
    "Farama-Foundation/Gymnasium": {
      category: "gaming", lang: "Python", stars: 10200, updated: "2026-12-16T15:46:00+08:00",
      tags: ["强化学习", "环境标准", "游戏 AI"],
      descEn: "An API standard for single-agent reinforcement learning.",
      desc: "强化学习领域的环境标准库，提供经典控制、雅达利游戏等统一接口，几乎所有游戏 AI 论文都在使用，也是入门强化学习与训练游戏智能体的最佳练手场。"
    },
    "danijar/crafter": {
      category: "gaming", lang: "Python", stars: 2300, updated: "2026-12-16T16:48:00+08:00",
      tags: ["生存探索", "强化学习", "基准环境"],
      descEn: "Crafter: A benchmark for open-ended reinforcement learning.",
      desc: "轻量的开放世界生存探索基准环境，画面类似手绘版的《我的世界》，智能体需要收集资源、解锁科技并维持生存，常被用于评测通用游戏智能。"
    },
    "minerl/minerl": {
      category: "gaming", lang: "Python", stars: 2600, updated: "2026-12-16T05:03:00+08:00",
      tags: ["我的世界", "强化学习", "竞赛平台"],
      descEn: "MineRL: Towards AI in Minecraft.",
      desc: "基于《我的世界》的强化学习研究平台与竞赛数据，提供标准化的观察与动作接口，让智能体从像素画面学习采集、合成与生存等长程目标。"
    },
    "Farama-Foundation/PettingZoo": {
      category: "gaming", lang: "Python", stars: 3200, updated: "2026-12-16T20:28:00+08:00",
      tags: ["多智能体环境", "强化学习", "标准接口"],
      descEn: "An API standard for multi-agent reinforcement learning.",
      desc: "面向多智能体强化学习的环境标准库，内置扑克、棋类与多人竞技等大量现成环境，接口统一、依赖轻量，适合对抗与合作型游戏 AI 的算法验证。"
    },
    "openai/retro": {
      category: "gaming", lang: "C", stars: 3500, updated: "2026-12-17T05:09:00+08:00",
      tags: ["复古游戏", "强化学习", "模拟器"],
      descEn: "Retro Games in Gym.",
      desc: "把多款复古游戏机接进强化学习环境的开源项目，自带游戏库、模拟器与统一接口，研究者和爱好者常拿它训练 AI 玩经典游戏并做算法对比。"
    },
    "openai/neural-mmo": {
      category: "gaming", lang: "Python", stars: 1600, updated: "2026-12-16T13:58:00+08:00",
      tags: ["多智能体", "大规模", "生存模拟"],
      descEn: "Neural MMO is a massively multiagent environment for AI research.",
      desc: "面向大规模多智能体研究的虚拟世界，最多可同时容纳上百个智能体在程序生成的地图上采集、战斗与竞争，用来观察群体策略和涌现社会行为。"
    },
    "diambra/arena": {
      category: "gaming", lang: "Python", stars: 700, updated: "2026-12-16T02:54:00+08:00",
      tags: ["格斗游戏", "对战 AI", "强化学习"],
      descEn: "DIAMBRA Arena: a New Interface for Reinforcement Learning Environments of Fighting Games.",
      desc: "把多款街机格斗游戏包装成标准强化学习接口的竞技场，提供像素观察、连招奖励与在线对战，适合研究格斗 AI、模仿学习与自博弈训练。"
    },
    "infiniflow/ragflow": {
      category: "rag", lang: "Python", stars: 72500, updated: "2026-12-17T09:48:00+08:00",
      tags: ["深度文档理解", "RAG 引擎", "知识库"],
      descEn: "RAGFlow is a leading open-source Retrieval-Augmented Generation engine.",
      desc: "基于深度文档理解的开源 RAG 引擎，能解析 PDF、表格、幻灯片等复杂版式并做细粒度切分，配套可视化问答界面，适合企业搭建基于文档的智能客服与知识助手。"
    },
    "mem0ai/mem0": {
      category: "rag", lang: "Python", stars: 43500, updated: "2026-12-16T17:25:00+08:00",
      tags: ["长期记忆", "记忆层", "智能体"],
      descEn: "Memory layer for AI Agents.",
      desc: "给 AI 助手加装长期记忆的开源记忆层，自动从对话中提取、更新和检索用户偏好与历史事实，支持多种向量库与图数据库，让智能体越用越懂你。"
    },
    "labring/FastGPT": {
      category: "rag", lang: "TypeScript", stars: 27500, updated: "2026-12-16T06:09:00+08:00",
      tags: ["知识库编排", "工作流", "私有部署"],
      descEn: "FastGPT is a knowledge-based platform built on the LLMs.",
      desc: "开源的 AI 应用与知识库编排平台，把文档上传、向量检索、工作流画布与模型配置整合在一起，提供可视化调试界面，适合企业快速搭建专属知识库问答。"
    },
    "topoteretes/cognee": {
      category: "rag", lang: "Python", stars: 8600, updated: "2026-12-17T08:28:00+08:00",
      tags: ["知识图谱", "记忆框架", "图数据库"],
      descEn: "Memory engine and knowledge graph framework for AI agents.",
      desc: "把知识图谱与向量检索结合起来的 AI 记忆框架，几条代码就能为智能体建立可查询的知识网络，支持从文档与对话中持续抽取并关联信息，扩展性强。"
    },
    "Mintplex-Labs/anything-llm": {
      category: "rag", lang: "JavaScript", stars: 50000, updated: "2026-12-16T05:41:00+08:00",
      tags: ["私有问答", "多用户", "一体化"],
      descEn: "The all-in-one Desktop & Docker AI application with built-in RAG and AI agents.",
      desc: "一体化的私有知识库与文档问答工具，接入本地或云端模型后即可与 PDF、Word、网页对话，支持多工作区、权限管理和桌面版，部署简单，个人和小团队都适用。"
    },
    "run-llama/llama_index": {
      category: "rag", lang: "Python", stars: 43500, updated: "2026-12-16T13:08:00+08:00",
      tags: ["数据框架", "索引", "文档解析"],
      descEn: "LlamaIndex is the leading framework for building LLM-powered agents over your data.",
      desc: "面向大模型的数据框架，把文档切分、索引构建、检索与查询流程标准化，内置丰富的连接器与智能体能力，是搭建 RAG 系统的通用底座。"
    },
    "khoj-ai/khoj": {
      category: "rag", lang: "Python", stars: 33500, updated: "2026-12-17T06:24:00+08:00",
      tags: ["个人知识库", "语义搜索", "自托管"],
      descEn: "Your AI second brain. Self-hostable. Get answers from the web or your docs.",
      desc: "开源的私有个人 AI 助手，把笔记、文档、邮件与网页资料统一索引，支持语义搜索与自动汇总研究成果，可接入本地模型，适合管理个人第二大脑。"
    },
    "Cinnamon/kotaemon": {
      category: "rag", lang: "Python", stars: 24000, updated: "2026-12-16T16:51:00+08:00",
      tags: ["文档问答", "可视化", "可定制"],
      descEn: "An open-source RAG-based tool for chatting with your documents.",
      desc: "开源的 RAG 文档问答界面，支持多模态解析、混合检索与引用溯源，提供可插拔的模型与向量库配置，适合想自己掌控检索全流程的开发者。"
    },
    "microsoft/graphrag": {
      category: "rag", lang: "Python", stars: 28500, updated: "2026-12-16T05:15:00+08:00",
      tags: ["知识图谱", "全局问答", "微软"],
      descEn: "A modular graph-based Retrieval-Augmented Generation (RAG) system.",
      desc: "微软开源的知识图谱增强 RAG 方案，先用大模型从文档里抽取实体关系并建图，再结合社区摘要回答全局性问题，适合处理需要跨文档归纳的资料集。"
    },
    "langchain-ai/langchain": {
      category: "rag", lang: "Python", stars: 118000, updated: "2026-12-16T19:22:00+08:00",
      tags: ["编排框架", "检索链", "生态"],
      descEn: "The platform for reliable agents.",
      desc: "最流行的大模型应用开发框架，把模型、提示词、检索器与工具调用统一成可组合的链条，拥有庞大的集成生态与示例，是入门 RAG 与智能体开发的起点。"
    },
    "qdrant/qdrant": {
      category: "rag", lang: "Rust", stars: 26500, updated: "2026-12-16T17:19:00+08:00",
      tags: ["向量数据库", "Rust", "过滤检索"],
      descEn: "Qdrant - High-performance, massive-scale Vector Database and Vector Search Engine.",
      desc: "用 Rust 编写的高性能向量数据库，支持带过滤条件的相似度检索、标量量化与分布式扩展，部署轻量、接口友好，是 RAG 应用常见的向量存储选择。"
    },
    "milvus-io/milvus": {
      category: "rag", lang: "Go", stars: 38500, updated: "2026-12-17T05:00:00+08:00",
      tags: ["向量数据库", "云原生", "十亿级"],
      descEn: "Milvus is a high-performance, cloud-native vector database built for scalable vector ANN search.",
      desc: "云原生高性能向量数据库，面向十亿级向量检索场景，支持多种索引类型与存算分离架构，生态成熟，被大量企业用于生产环境的语义搜索与推荐系统。"
    },
    "chroma-core/chroma": {
      category: "rag", lang: "Rust", stars: 23500, updated: "2026-12-16T06:22:00+08:00",
      tags: ["嵌入式向量库", "开发友好", "轻量"],
      descEn: "Chroma - the open-source search engine for AI.",
      desc: "对开发者最友好的开源向量数据库之一，几行代码就能把文档嵌入、存储与语义检索跑起来，支持本地嵌入式与客户端服务两种模式，非常适合快速原型验证。"
    },
    "pgvector/pgvector": {
      category: "rag", lang: "C", stars: 16000, updated: "2026-12-17T00:00:00+08:00",
      tags: ["Postgres 扩展", "向量检索", "生产可用"],
      descEn: "Open-source vector similarity search for Postgres.",
      desc: "给 Postgres 增加向量类型与相似度检索能力的开源扩展，支持精确与近似最近邻索引，可直接复用现有数据库的备份、权限与事务，适合想少引入组件的团队。"
    },
    "deepset-ai/haystack": {
      category: "rag", lang: "Python", stars: 22500, updated: "2026-12-16T14:24:00+08:00",
      tags: ["RAG 编排", "生产级", "管道"],
      descEn: "AI orchestration framework to build customizable, production-ready LLM applications.",
      desc: "面向生产环境的检索增强生成编排框架，用管道把文档处理、检索、生成与评估串成可测试的流程，组件丰富，适合构建需要稳定上线的企业问答与搜索应用。"
    },
    "explodinggradients/ragas": {
      category: "rag", lang: "Python", stars: 11000, updated: "2026-12-16T03:02:00+08:00",
      tags: ["RAG 评估", "自动指标", "测试集"],
      descEn: "Supercharge Your LLM Application Evaluations.",
      desc: "专门评测检索增强生成系统的开源库，自动生成测试问题并提供忠实度、答案相关性等指标，帮助定位是检索还是生成环节拖了后腿，适合做上线前质量把关。"
    },
    "Unstructured-IO/unstructured": {
      category: "rag", lang: "Python", stars: 12500, updated: "2026-12-16T02:39:00+08:00",
      tags: ["文档解析", "数据预处理", "多格式"],
      descEn: "Convert documents to structured data effortlessly.",
      desc: "开源的文档预处理工具，把 PDF、Word、HTML、邮件等杂乱文件按标题、段落与表格拆成结构化元素，是给 RAG 系统清洗与切分资料的常用组件。"
    },
    "HKUDS/LightRAG": {
      category: "rag", lang: "Python", stars: 22500, updated: "2026-12-16T05:20:00+08:00",
      tags: ["轻量图检索", "快速", "实体关系"],
      descEn: "LightRAG: Simple and Fast Retrieval-Augmented Generation.",
      desc: "香港大学开源的轻量图增强检索框架，用大模型抽取实体与关系形成图结构并按双层检索召回，效果优于朴素向量检索，代码轻巧、易集成到现有管线。"
    },
    "1Panel-dev/MaxKB": {
      category: "rag", lang: "Python", stars: 17800, updated: "2026-12-17T01:52:00+08:00",
      tags: ["企业知识库", "可视化编排", "国产"],
      descEn: "MaxKB is an open-source platform for building enterprise-grade agents with RAG.",
      desc: "开源的企业级知识库问答系统，上传文档即可完成切分与向量化，支持工作流编排、多模型接入与权限管理，中文界面完善，适合内部资料快速变问答助手。"
    },
    "QuivrHQ/quivr": {
      category: "rag", lang: "Python", stars: 38500, updated: "2026-12-16T08:10:00+08:00",
      tags: ["第二大脑", "检索问答", "可自托管"],
      descEn: "Opiniated RAG for integrating GenAI in your apps.",
      desc: "面向个人与团队的开源第二大脑，把文件与笔记接入检索问答并支持分享与多模型切换，提供托管与自部署方式，适合想快速拥有私有知识助手的人。"
    },
    "microsoft/generative-ai-for-beginners": {
      category: "learning", lang: "Jupyter Notebook", stars: 87000, updated: "2026-12-16T22:41:00+08:00",
      tags: ["入门课程", "微软", "实战示例"],
      descEn: "21 Lessons, Get Started Building with Generative AI.",
      desc: "微软推出的生成式 AI 入门课程，共二十余节，从提示工程、检索增强到智能体都有配图讲解与可运行示例，覆盖 Python 与 JavaScript 版本，零基础也能跟上。"
    },
    "rasbt/LLMs-from-scratch": {
      category: "learning", lang: "Jupyter Notebook", stars: 74500, updated: "2026-12-16T13:35:00+08:00",
      tags: ["从零实现", "书籍配套", "PyTorch"],
      descEn: "Implement a ChatGPT-like LLM in PyTorch from scratch, step by step.",
      desc: "同名书籍的配套代码，用 PyTorch 从零实现注意力、GPT 架构、预训练与指令微调，逐步讲解每个模块，不依赖现成高层库，是理解大模型原理的最佳实践。"
    },
    "Shubhamsaboo/awesome-llm-apps": {
      category: "learning", lang: "Python", stars: 52500, updated: "2026-12-16T04:34:00+08:00",
      tags: ["项目合集", "实战案例", "开源"],
      descEn: "100+ AI Agent & RAG apps you can really run.",
      desc: "收集了大量可直接运行的大模型应用示例，从检索增强、智能体到多模态与语音项目都附有源码和说明，按难度分类清晰，适合照着练手或寻找项目灵感。"
    },
    "jingyaogong/minimind": {
      category: "learning", lang: "Python", stars: 37200, updated: "2026-12-16T06:03:00+08:00",
      tags: ["从零训练", "小模型", "教程"],
      descEn: "Train a 26M parameter GPT from scratch in 3 hours on a personal GPU.",
      desc: "从零手写并训练一个小参数语言模型的中文教程项目，只用少量算力与公开数据就能走完预训练和指令微调全流程，讲解细致，适合动手理解大模型训练。"
    },
    "karpathy/nanoGPT": {
      category: "learning", lang: "Python", stars: 44500, updated: "2026-12-17T01:04:00+08:00",
      tags: ["GPT 实现", "教学", "PyTorch"],
      descEn: "The simplest, fastest repository for training/finetuning medium-sized GPTs.",
      desc: "Andrej Karpathy 写的最小可训练 GPT 实现，代码简洁到可以一口气读完，支持在莎士比亚文本或 GPT-2 权重上复现训练，是读懂 Transformer 的经典入口。"
    },
    "punkpeye/awesome-mcp-servers": {
      category: "learning", lang: "Markdown", stars: 62000, updated: "2026-12-17T00:39:00+08:00",
      tags: ["MCP", "精选列表", "工具扩展"],
      descEn: "A community maintained list of MCP Servers.",
      desc: "最全的 MCP 服务器精选列表，按数据库、浏览器、搜索、生产力工具等场景分类收录数百个项目，每个都附一句话说明，是给 AI 客户端扩展能力的起点。"
    },
    "dair-ai/Prompt-Engineering-Guide": {
      category: "learning", lang: "MDX", stars: 63500, updated: "2026-12-17T07:41:00+08:00",
      tags: ["提示工程", "教程", "论文集"],
      descEn: "Guides, papers, lecture, notebooks and resources for prompt engineering.",
      desc: "系统整理提示工程方法与论文的指南仓库，涵盖提示技巧、检索增强、智能体、对抗攻击与多模态等主题，配有中英文讲义和示例，适合当作团队内部培训教材。"
    },
    "NirDiamant/RAG_Techniques": {
      category: "learning", lang: "Jupyter Notebook", stars: 25000, updated: "2026-12-17T02:02:00+08:00",
      tags: ["RAG 技巧", "代码示例", "系统教程"],
      descEn: "This repository showcases various advanced techniques for RAG systems.",
      desc: "用可运行 Notebook 逐个演示检索增强进阶技巧的教程仓库，覆盖分块策略、重排序、混合检索、图谱检索与评估方法，每一步都配有图解和实现细节。"
    },
    "NirDiamant/GenAI_Agents": {
      category: "learning", lang: "Jupyter Notebook", stars: 18500, updated: "2026-12-16T21:37:00+08:00",
      tags: ["智能体教程", "实战案例", "设计模式"],
      descEn: "A comprehensive tutorial on building Generative AI Agents.",
      desc: "从最简单的对话到多智能体协作的生成式 AI 智能体教程合集，每个案例都有可运行代码和设计思路说明，覆盖记忆、工具调用与反思等核心模式。"
    },
    "f/awesome-chatgpt-prompts": {
      category: "learning", lang: "HTML", stars: 136000, updated: "2026-12-16T22:01:00+08:00",
      tags: ["提示词大全", "角色设定", "社区"],
      descEn: "This repo includes ChatGPT prompt curation to use LLM tools better.",
      desc: "社区维护的提示词大全，收集了上千条角色扮演与专业任务提示词，覆盖写作、编程、营销、面试等场景，可直接复制使用，也可作为写好提示词的参考范本。"
    },
    "microsoft/ML-For-Beginners": {
      category: "learning", lang: "Jupyter Notebook", stars: 76000, updated: "2026-12-16T03:03:00+08:00",
      tags: ["机器学习入门", "12 周课程", "微软"],
      descEn: "12 weeks, 26 lessons, 52 quizzes, classic Machine Learning for all.",
      desc: "微软的经典机器学习课程，12 周 26 节课覆盖回归、分类、聚类与推荐等主题，每节都有图示、测验和 Python 实践，零基础也能按节奏学完。"
    },
    "microsoft/AI-For-Beginners": {
      category: "learning", lang: "Jupyter Notebook", stars: 43500, updated: "2026-12-16T04:35:00+08:00",
      tags: ["人工智能入门", "12 周课程", "微软"],
      descEn: "12 Weeks, 24 Lessons, AI for All!",
      desc: "微软的 AI 入门课程，用 12 周时间讲清机器学习、神经网络、计算机视觉与生成式 AI 的基本概念，配有图示、测验和 Python 实验，适合作为系统学习的第一站。"
    },
    "microsoft/ai-agents-for-beginners": {
      category: "learning", lang: "Jupyter Notebook", stars: 19500, updated: "2026-12-17T07:03:00+08:00",
      tags: ["智能体入门", "微软课程", "实战示例"],
      descEn: "11 Lessons to Get Started Building AI Agents.",
      desc: "微软推出的 AI 智能体入门课程，用十余节课讲清智能体设计模式、工具调用、记忆与多智能体协作，配有可运行示例，适合作为智能体开发的第一份教材。"
    },
    "openai/openai-cookbook": {
      category: "learning", lang: "MDX", stars: 69000, updated: "2026-12-16T19:38:00+08:00",
      tags: ["官方示例", "API 实践", "技巧"],
      descEn: "Examples and guides for using the OpenAI API.",
      desc: "OpenAI 官方维护的实践示例合集，覆盖提示技巧、检索增强、工具调用、评估与多模态等常见任务，代码可直接运行，是查阅接口最佳实践的权威参考。"
    },
    "datawhalechina/self-llm": {
      category: "learning", lang: "Jupyter Notebook", stars: 23500, updated: "2026-12-16T19:48:00+08:00",
      tags: ["开源模型部署", "中文指南", "实践"],
      descEn: "Open-source LLM tasty guide.",
      desc: "开源大模型的部署与微调中文指南，逐家讲解主流模型如何在本地环境安装、推理与接入应用，步骤截图详尽，适合想在自己机器上跑通开源模型的同学。"
    },
    "Hannibal046/Awesome-LLM": {
      category: "learning", lang: "Markdown", stars: 28500, updated: "2026-12-16T13:48:00+08:00",
      tags: ["论文清单", "资源汇总", "大模型"],
      descEn: "Awesome-LLM: a curated list of Large Language Model.",
      desc: "维护得很勤的大模型资源清单，按预训练、微调、推理部署、评测与应用等主题整理论文、代码与工具，想系统追踪领域进展时可以直接从这里入手。"
    },
    "anthropics/prompt-eng-interactive-tutorial": {
      category: "learning", lang: "Jupyter Notebook", stars: 23500, updated: "2026-12-16T06:32:00+08:00",
      tags: ["提示工程", "交互教程", "Claude"],
      descEn: "Anthropic's Interactive Prompt Engineering Tutorial.",
      desc: "Anthropic 出品的交互式提示工程教程，通过九章练习由浅入深讲解清晰表达、逐步思考、工具使用与角色设定等技巧，每节都能在 Notebook 里直接试。"
    },
    "karpathy/nn-zero-to-hero": {
      category: "learning", lang: "Jupyter Notebook", stars: 16500, updated: "2026-12-16T11:19:00+08:00",
      tags: ["从零实现", "视频配套", "神经网络"],
      descEn: "Neural Networks: Zero to Hero.",
      desc: "从手写反向传播到实现字符级语言模型的系列课程代码，每节课配一个可运行 Notebook 与视频，循序渐进、动手为王，是补齐神经网络基础的高口碑材料。"
    },
    "datawhalechina/happy-llm": {
      category: "learning", lang: "Jupyter Notebook", stars: 15500, updated: "2026-12-16T03:16:00+08:00",
      tags: ["中文教程", "动手实践", "开源"],
      descEn: "A hands-on Chinese tutorial on LLM principles and practice.",
      desc: "开源的中文大模型教程，从 Transformer 基础、预训练到微调与部署逐步展开，配套代码与章节作业，适合国内学习者按部就班系统入门。"
    },
    "karpathy/micrograd": {
      category: "learning", lang: "Jupyter Notebook", stars: 12200, updated: "2026-12-16T19:13:00+08:00",
      tags: ["自动求导", "极简实现", "教学"],
      descEn: "A tiny scalar-valued autograd engine and a neural net library with a PyTorch-like API.",
      desc: "Karpathy 写的迷你自动求导引擎与神经网络库，几百行代码复刻了反向传播的核心思想，配合视频讲解能帮你彻底搞懂深度学习框架到底在做什么。"
    }
  },

  /* 11 个一级榜单各自的 Top 20 与独立快照（delta 相对本榜上一期快照） */
  rankings: {
    "daily": [
      { id: "Wan-Video/Wan2.2", growth: 1420, delta: 2 },
      { id: "index-tts/index-tts", growth: 1180, delta: null },
      { id: "google-gemini/gemini-cli", growth: 980, delta: -1 },
      { id: "mem0ai/mem0", growth: 860, delta: 5 },
      { id: "microsoft/markitdown", growth: 790, delta: 0 },
      { id: "browser-use/browser-use", growth: 720, delta: -2 },
      { id: "sst/opencode", growth: 690, delta: null },
      { id: "upstash/context7", growth: 640, delta: 3 },
      { id: "microsoft/OmniParser", growth: 590, delta: null },
      { id: "OpenHands/OpenHands", growth: 560, delta: -4 },
      { id: "RVC-Boss/GPT-SoVITS", growth: 520, delta: 1 },
      { id: "jingyaogong/minimind", growth: 480, delta: null },
      { id: "unslothai/unsloth", growth: 450, delta: -3 },
      { id: "microsoft/TinyTroupe", growth: 420, delta: null },
      { id: "Skyvern-AI/skyvern", growth: 390, delta: 4 },
      { id: "labring/FastGPT", growth: 360, delta: -3 },
      { id: "exo-explore/exo", growth: 330, delta: null },
      { id: "topoteretes/cognee", growth: 310, delta: 2 },
      { id: "mendableai/firecrawl", growth: 295, delta: -4 },
      { id: "karpathy/nanoGPT", growth: 270, delta: -3 }
    ],
    "weekly": [
      { id: "ollama/ollama", growth: 9800, delta: 1 },
      { id: "comfyanonymous/ComfyUI", growth: 9200, delta: -1 },
      { id: "langgenius/dify", growth: 8400, delta: 1 },
      { id: "n8n-io/n8n", growth: 7600, delta: -1 },
      { id: "google-gemini/gemini-cli", growth: 7100, delta: null },
      { id: "unslothai/unsloth", growth: 6500, delta: 5 },
      { id: "RVC-Boss/GPT-SoVITS", growth: 6100, delta: -2 },
      { id: "Shubhamsaboo/awesome-llm-apps", growth: 5600, delta: null },
      { id: "mem0ai/mem0", growth: 5200, delta: 3 },
      { id: "browser-use/browser-use", growth: 4900, delta: -3 },
      { id: "open-webui/open-webui", growth: 4500, delta: -2 },
      { id: "microsoft/markitdown", growth: 4200, delta: -4 },
      { id: "upstash/context7", growth: 3900, delta: null },
      { id: "rasbt/LLMs-from-scratch", growth: 3600, delta: 1 },
      { id: "Skyvern-AI/skyvern", growth: 3300, delta: 4 },
      { id: "fishaudio/fish-speech", growth: 3000, delta: null },
      { id: "hiyouga/LLaMA-Factory", growth: 2800, delta: 3 },
      { id: "infiniflow/ragflow", growth: 2600, delta: -5 },
      { id: "SillyTavern/SillyTavern", growth: 2400, delta: null },
      { id: "sst/opencode", growth: 2200, delta: -4 }
    ],
    "monthly": [
      { id: "ollama/ollama", growth: 38000, delta: 0 },
      { id: "comfyanonymous/ComfyUI", growth: 34500, delta: 1 },
      { id: "langgenius/dify", growth: 31000, delta: -1 },
      { id: "n8n-io/n8n", growth: 28000, delta: 2 },
      { id: "lobehub/lobe-chat", growth: 25000, delta: -1 },
      { id: "OpenHands/OpenHands", growth: 23000, delta: 3 },
      { id: "rasbt/LLMs-from-scratch", growth: 21000, delta: -2 },
      { id: "infiniflow/ragflow", growth: 19000, delta: 3 },
      { id: "unslothai/unsloth", growth: 17500, delta: -2 },
      { id: "RVC-Boss/GPT-SoVITS", growth: 16000, delta: 2 },
      { id: "google-gemini/gemini-cli", growth: 15000, delta: null },
      { id: "hiyouga/LLaMA-Factory", growth: 13800, delta: -4 },
      { id: "mem0ai/mem0", growth: 12600, delta: 2 },
      { id: "open-webui/open-webui", growth: 11500, delta: -4 },
      { id: "microsoft/generative-ai-for-beginners", growth: 10500, delta: 1 },
      { id: "browser-use/browser-use", growth: 9600, delta: null },
      { id: "Genesis-Embodied-AI/Genesis", growth: 8800, delta: 1 },
      { id: "Wan-Video/Wan2.2", growth: 8000, delta: null },
      { id: "vllm-project/vllm", growth: 7300, delta: -5 },
      { id: "punkpeye/awesome-mcp-servers", growth: 6600, delta: 0 }
    ],
    "agent": [
      { id: "browser-use/browser-use", growth: 1380, delta: 0 },
      { id: "google/adk-python", growth: 1290, delta: null },
      { id: "langgenius/dify", growth: 1210, delta: 0 },
      { id: "n8n-io/n8n", growth: 1130, delta: 2 },
      { id: "huggingface/smolagents", growth: 1060, delta: null },
      { id: "OpenHands/OpenHands", growth: 990, delta: -2 },
      { id: "crewAIInc/crewAI", growth: 920, delta: 3 },
      { id: "block/goose", growth: 870, delta: -1 },
      { id: "openai/openai-agents-python", growth: 820, delta: null },
      { id: "microsoft/autogen", growth: 770, delta: 1 },
      { id: "FoundationAgents/MetaGPT", growth: 720, delta: -3 },
      { id: "FlowiseAI/Flowise", growth: 670, delta: 0 },
      { id: "Significant-Gravitas/AutoGPT", growth: 630, delta: 2 },
      { id: "agno-agi/agno", growth: 590, delta: null },
      { id: "langchain-ai/langgraph", growth: 550, delta: -2 },
      { id: "Skyvern-AI/skyvern", growth: 510, delta: 4 },
      { id: "kortix-ai/suna", growth: 480, delta: -1 },
      { id: "QwenLM/Qwen-Agent", growth: 450, delta: null },
      { id: "coleam00/Archon", growth: 420, delta: 0 },
      { id: "microsoft/OmniParser", growth: 390, delta: -3 }
    ],
    "multimodal": [
      { id: "comfyanonymous/ComfyUI", growth: 1520, delta: 1 },
      { id: "Wan-Video/Wan2.2", growth: 1410, delta: -1 },
      { id: "index-tts/index-tts", growth: 1300, delta: null },
      { id: "RVC-Boss/GPT-SoVITS", growth: 1180, delta: 0 },
      { id: "fishaudio/fish-speech", growth: 1060, delta: 1 },
      { id: "QwenLM/Qwen2.5-VL", growth: 960, delta: 1 },
      { id: "KwaiVGI/LivePortrait", growth: 900, delta: -2 },
      { id: "OpenGVLab/InternVL", growth: 840, delta: null },
      { id: "Lightricks/LTX-Video", growth: 790, delta: 0 },
      { id: "ace-step/ACE-Step", growth: 750, delta: 2 },
      { id: "Tencent-Hunyuan/HunyuanVideo", growth: 710, delta: -1 },
      { id: "hexgrad/kokoro", growth: 670, delta: -1 },
      { id: "OpenTalker/SadTalker", growth: 630, delta: null },
      { id: "hacksider/Deep-Live-Cam", growth: 590, delta: 0 },
      { id: "invoke-ai/InvokeAI", growth: 550, delta: 3 },
      { id: "genmoai/mochi", growth: 510, delta: -1 },
      { id: "danielgatis/rembg", growth: 480, delta: null },
      { id: "AUTOMATIC1111/stable-diffusion-webui", growth: 450, delta: -2 },
      { id: "TMElyralab/MuseTalk", growth: 420, delta: 1 },
      { id: "Stability-AI/generative-models", growth: 390, delta: -1 }
    ],
    "productivity": [
      { id: "open-webui/open-webui", growth: 1270, delta: 0 },
      { id: "CherryHQ/cherry-studio", growth: 1180, delta: null },
      { id: "lobehub/lobe-chat", growth: 1110, delta: 1 },
      { id: "microsoft/markitdown", growth: 1040, delta: -1 },
      { id: "ChatGPTNextWeb/NextChat", growth: 970, delta: 7 },
      { id: "docling-project/docling", growth: 910, delta: null },
      { id: "danny-avila/LibreChat", growth: 860, delta: -2 },
      { id: "chatboxai/chatbox", growth: 810, delta: -1 },
      { id: "janhq/jan", growth: 760, delta: -1 },
      { id: "PaddlePaddle/PaddleOCR", growth: 720, delta: -1 },
      { id: "reorproject/reor", growth: 680, delta: null },
      { id: "oobabooga/text-generation-webui", growth: 640, delta: 1 },
      { id: "nanobrowser/nanobrowser", growth: 600, delta: 1 },
      { id: "enricoros/big-AGI", growth: 560, delta: -4 },
      { id: "Byaidu/PDFMathTranslate", growth: 530, delta: null },
      { id: "toeverything/AFFiNE", growth: 500, delta: 0 },
      { id: "siyuan-note/siyuan", growth: 470, delta: 1 },
      { id: "activepieces/activepieces", growth: 440, delta: 1 },
      { id: "OpenAdaptAI/OpenAdapt", growth: 410, delta: -2 },
      { id: "miurla/morphic", growth: 380, delta: 0 }
    ],
    "devtools": [
      { id: "google-gemini/gemini-cli", growth: 1580, delta: 2 },
      { id: "sst/opencode", growth: 1490, delta: null },
      { id: "openai/codex", growth: 1400, delta: 2 },
      { id: "anthropics/claude-code", growth: 1310, delta: -3 },
      { id: "cline/cline", growth: 1230, delta: -1 },
      { id: "upstash/context7", growth: 1150, delta: null },
      { id: "Aider-AI/aider", growth: 1080, delta: 2 },
      { id: "modelcontextprotocol/servers", growth: 1010, delta: 0 },
      { id: "mendableai/firecrawl", growth: 950, delta: 2 },
      { id: "github/github-mcp-server", growth: 900, delta: null },
      { id: "RooCodeInc/Roo-Code", growth: 850, delta: -4 },
      { id: "microsoft/playwright-mcp", growth: 800, delta: 0 },
      { id: "TabbyML/tabby", growth: 760, delta: 1 },
      { id: "continuedev/continue", growth: 720, delta: -1 },
      { id: "stackblitz/bolt.new", growth: 680, delta: null },
      { id: "musistudio/claude-code-router", growth: 640, delta: 1 },
      { id: "unclecode/crawl4ai", growth: 600, delta: 1 },
      { id: "princeton-nlp/SWE-agent", growth: 560, delta: 2 },
      { id: "e2b-dev/E2B", growth: 530, delta: null },
      { id: "stitionai/devika", growth: 500, delta: -4 }
    ],
    "inference": [
      { id: "ollama/ollama", growth: 1390, delta: null },
      { id: "ggml-org/llama.cpp", growth: 1300, delta: 1 },
      { id: "unslothai/unsloth", growth: 1210, delta: -1 },
      { id: "QwenLM/Qwen3", growth: 1130, delta: null },
      { id: "vllm-project/vllm", growth: 1050, delta: 1 },
      { id: "sgl-project/sglang", growth: 980, delta: -1 },
      { id: "hiyouga/LLaMA-Factory", growth: 920, delta: 0 },
      { id: "exo-explore/exo", growth: 860, delta: 0 },
      { id: "deepseek-ai/DeepSeek-V3", growth: 810, delta: null },
      { id: "ggml-org/whisper.cpp", growth: 760, delta: 4 },
      { id: "NVIDIA/TensorRT-LLM", growth: 710, delta: -1 },
      { id: "huggingface/peft", growth: 670, delta: -1 },
      { id: "karpathy/llm.c", growth: 630, delta: null },
      { id: "microsoft/onnxruntime", growth: 590, delta: 2 },
      { id: "openvinotoolkit/openvino", growth: 550, delta: -3 },
      { id: "Tencent/ncnn", growth: 520, delta: -1 },
      { id: "alibaba/MNN", growth: 490, delta: 0 },
      { id: "songquanpeng/one-api", growth: 460, delta: 0 },
      { id: "NVIDIA/Megatron-LM", growth: 430, delta: 1 },
      { id: "microsoft/BitNet", growth: 400, delta: -1 }
    ],
    "gaming": [
      { id: "BAAI-Agents/Cradle", growth: 930, delta: null },
      { id: "SillyTavern/SillyTavern", growth: 880, delta: 2 },
      { id: "elizaOS/eliza", growth: 830, delta: 0 },
      { id: "Genesis-Embodied-AI/Genesis", growth: 780, delta: -2 },
      { id: "a16z-infra/ai-town", growth: 720, delta: 4 },
      { id: "joonspk-research/generative_agents", growth: 670, delta: null },
      { id: "google-deepmind/concordia", growth: 620, delta: -2 },
      { id: "microsoft/TinyTroupe", growth: 580, delta: 0 },
      { id: "MineDojo/Voyager", growth: 540, delta: -2 },
      { id: "Unity-Technologies/ml-agents", growth: 500, delta: 4 },
      { id: "google-deepmind/mujoco", growth: 470, delta: null },
      { id: "OpenBMB/AgentVerse", growth: 440, delta: -2 },
      { id: "PufferAI/PufferLib", growth: 410, delta: -1 },
      { id: "Farama-Foundation/Gymnasium", growth: 380, delta: 3 },
      { id: "danijar/crafter", growth: 350, delta: null },
      { id: "minerl/minerl", growth: 320, delta: 3 },
      { id: "Farama-Foundation/PettingZoo", growth: 290, delta: -4 },
      { id: "openai/retro", growth: 260, delta: null },
      { id: "openai/neural-mmo", growth: 230, delta: 1 },
      { id: "diambra/arena", growth: 200, delta: -4 }
    ],
    "rag": [
      { id: "infiniflow/ragflow", growth: 1320, delta: null },
      { id: "mem0ai/mem0", growth: 1240, delta: 3 },
      { id: "Mintplex-Labs/anything-llm", growth: 1160, delta: -1 },
      { id: "run-llama/llama_index", growth: 1080, delta: -1 },
      { id: "HKUDS/LightRAG", growth: 1010, delta: -1 },
      { id: "microsoft/graphrag", growth: 950, delta: 0 },
      { id: "qdrant/qdrant", growth: 900, delta: null },
      { id: "langchain-ai/langchain", growth: 860, delta: 1 },
      { id: "labring/FastGPT", growth: 820, delta: -1 },
      { id: "khoj-ai/khoj", growth: 780, delta: 1 },
      { id: "Cinnamon/kotaemon", growth: 740, delta: 2 },
      { id: "milvus-io/milvus", growth: 700, delta: null },
      { id: "chroma-core/chroma", growth: 660, delta: 4 },
      { id: "deepset-ai/haystack", growth: 620, delta: -4 },
      { id: "topoteretes/cognee", growth: 580, delta: 0 },
      { id: "pgvector/pgvector", growth: 550, delta: null },
      { id: "Unstructured-IO/unstructured", growth: 510, delta: -3 },
      { id: "explodinggradients/ragas", growth: 480, delta: 2 },
      { id: "1Panel-dev/MaxKB", growth: 450, delta: -1 },
      { id: "QuivrHQ/quivr", growth: 420, delta: -1 }
    ],
    "learning": [
      { id: "microsoft/generative-ai-for-beginners", growth: 1210, delta: 0 },
      { id: "rasbt/LLMs-from-scratch", growth: 1140, delta: 0 },
      { id: "Shubhamsaboo/awesome-llm-apps", growth: 1080, delta: null },
      { id: "f/awesome-chatgpt-prompts", growth: 1020, delta: 2 },
      { id: "dair-ai/Prompt-Engineering-Guide", growth: 960, delta: -1 },
      { id: "openai/openai-cookbook", growth: 910, delta: -1 },
      { id: "microsoft/ML-For-Beginners", growth: 860, delta: 3 },
      { id: "microsoft/ai-agents-for-beginners", growth: 820, delta: null },
      { id: "punkpeye/awesome-mcp-servers", growth: 780, delta: -2 },
      { id: "microsoft/AI-For-Beginners", growth: 740, delta: -1 },
      { id: "jingyaogong/minimind", growth: 700, delta: 2 },
      { id: "datawhalechina/self-llm", growth: 660, delta: null },
      { id: "karpathy/nanoGPT", growth: 620, delta: 1 },
      { id: "Hannibal046/Awesome-LLM", growth: 590, delta: -3 },
      { id: "anthropics/prompt-eng-interactive-tutorial", growth: 560, delta: 0 },
      { id: "NirDiamant/RAG_Techniques", growth: 530, delta: 2 },
      { id: "NirDiamant/GenAI_Agents", growth: 500, delta: null },
      { id: "karpathy/nn-zero-to-hero", growth: 470, delta: -2 },
      { id: "datawhalechina/happy-llm", growth: 440, delta: 1 },
      { id: "karpathy/micrograd", growth: 410, delta: -1 }
    ]
  }
};
