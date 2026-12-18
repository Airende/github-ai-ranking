"""11 个平级一级榜单的定义与分类目录。

每个榜单都有独立的窗口（日 / 周 / 月 / 分类榜为 7 天）与独立快照序列，
growth 一律指「该窗口内的新增 Star」。
"""
from __future__ import annotations

BOARDS = [
    {"id": "daily", "type": "period", "name": "日榜", "tab": "日榜", "eyebrow": "DAILY TRENDING",
     "prev": "对比昨日榜单", "desc": "全站 AI 开源项目 24 小时涨星 Top 20", "window_days": 1, "trending": "daily"},
    {"id": "weekly", "type": "period", "name": "周榜", "tab": "周榜", "eyebrow": "WEEKLY TRENDING",
     "prev": "对比上周榜单", "desc": "全站 AI 开源项目 7 天涨星 Top 20（已剔除当日日榜已上榜项目，不足按 7 天涨星顺延补位）",
     "note": "已剔除当日日榜已上榜项目", "window_days": 7, "trending": "weekly"},
    {"id": "monthly", "type": "period", "name": "月榜", "tab": "月榜", "eyebrow": "MONTHLY TRENDING",
     "prev": "对比上月榜单", "desc": "全站 AI 开源项目 30 天涨星 Top 20（已剔除当日日榜与本周周榜已上榜项目，不足按 30 天涨星顺延补位）",
     "note": "已剔除日榜与周榜已上榜项目", "window_days": 30, "trending": "monthly"},
    {"id": "rising", "type": "period", "name": "上升最快", "tab": "上升最快", "eyebrow": "FASTEST RISING",
     "prev": "对比昨日榜单", "desc": "近 7 天涨速最快的 AI 项目（涨速 = 近 7 天新增 ÷ 7 天前总 Star）",
     "window_days": 7, "trending": "weekly", "metric": "rate"},
    {"id": "newstar", "type": "period", "name": "新星榜", "tab": "新星榜", "eyebrow": "NEW STARS",
     "prev": "对比昨日榜单", "desc": "近 90 天创建、总 Star < 5k 的小众新项目，按近 7 天涨速排序",
     "window_days": 7, "trending": "weekly", "metric": "rate"},
    {"id": "agent", "type": "category", "name": "Agent / 智能体", "tab": "Agent/智能体", "eyebrow": "CATEGORY · AGENT",
     "prev": "对比上次快照", "desc": "自动化工作流、多智能体框架", "window_days": 7},
    {"id": "multimodal", "type": "category", "name": "视频 / 图像 / 音频", "tab": "视频/图像/音频", "eyebrow": "CATEGORY · MULTIMODAL",
     "prev": "对比上次快照", "desc": "多模态生成、剪辑、语音、数字人", "window_days": 7},
    {"id": "productivity", "type": "category", "name": "办公与效率", "tab": "办公与效率", "eyebrow": "CATEGORY · PRODUCTIVITY",
     "prev": "对比上次快照", "desc": "写作、笔记、日程、日常工作提效", "window_days": 7},
    {"id": "devtools", "type": "category", "name": "开发与编程工具", "tab": "开发与编程工具", "eyebrow": "CATEGORY · DEVTOOLS",
     "prev": "对比上次快照", "desc": "AI 编程助手、MCP、CLI、开发框架", "window_days": 7},
    {"id": "inference", "type": "category", "name": "模型与推理优化", "tab": "模型与推理优化", "eyebrow": "CATEGORY · INFERENCE",
     "prev": "对比上次快照", "desc": "模型量化、加速、微调、部署优化", "window_days": 7},
    {"id": "gaming", "type": "category", "name": "AI 游戏与交互", "tab": "AI 游戏与交互", "eyebrow": "CATEGORY · GAMING",
     "prev": "对比上次快照", "desc": "游戏 NPC、生成式互动、娱乐应用", "window_days": 7},
    {"id": "rag", "type": "category", "name": "知识库 / RAG", "tab": "知识库/RAG", "eyebrow": "CATEGORY · RAG",
     "prev": "对比上次快照", "desc": "检索增强、文档问答、记忆系统", "window_days": 7},
    {"id": "learning", "type": "category", "name": "学习资料 / 精选合集", "tab": "学习资料/精选合集", "eyebrow": "CATEGORY · LEARNING",
     "prev": "对比上次快照", "desc": "教程、Awesome 列表、论文汇总", "window_days": 7},
]
BOARD_IDS = [b["id"] for b in BOARDS]
CATEGORY_IDS = [b["id"] for b in BOARDS if b["type"] == "category"]
BOARD_BY_ID = {b["id"]: b for b in BOARDS}

# 分类说明（同时用于给大模型的分类提示）
CATEGORY_HINTS = {
    "agent": "Agent / 智能体：AI 智能体框架、多智能体协作、自动化工作流、浏览器/电脑操作智能体、通用 AI 助手",
    "multimodal": "视频 / 图像 / 音频：图像生成与编辑、视频生成、语音合成与识别、数字人、音乐生成、多模态模型",
    "productivity": "办公与效率：AI 写作、笔记、知识管理、会议记录、文档处理（OCR/PDF/表格）、聊天客户端与 AI 工作台",
    "devtools": "开发与编程工具：AI 编程助手、代码补全、CLI 智能体、MCP 服务、测试与调试工具、AI 应用开发框架与 SDK",
    "inference": "模型与推理优化：推理引擎与服务部署、量化与压缩、微调与训练框架、加速库、端侧推理、模型运行器",
    "gaming": "AI 游戏与交互：游戏智能体、强化学习环境、游戏 NPC、生成式互动娱乐、陪伴/角色扮演应用",
    "rag": "知识库 / RAG：检索增强生成、向量数据库、文档问答、长期记忆、GraphRAG、RAG 评估工具",
    "learning": "学习资料 / 精选合集：AI 教程、课程、Awesome 列表、论文/资源汇总、提示词指南、最佳实践示例库",
}

# GitHub 语言配色（前端语言色点使用；未知语言由前端回退为灰色）
LANGUAGE_COLORS = {
    "Python": "#3572A5", "TypeScript": "#3178C6", "JavaScript": "#E8D44D", "Go": "#00ADD8",
    "Rust": "#DEA584", "C++": "#F34B7D", "C": "#555555", "C#": "#178600",
    "Jupyter Notebook": "#DA5B0B", "Markdown": "#083FA1", "MDX": "#FCB32C", "HTML": "#E34C26",
    "Java": "#B07219", "Kotlin": "#A97BFF", "Swift": "#F05138", "Shell": "#89E051",
    "Vue": "#41B883", "Svelte": "#FF3E00", "PHP": "#4F5D95", "Ruby": "#701516",
    "Dart": "#00B4AB", "Zig": "#EC915C", "CSS": "#563D7C", "SCSS": "#C6538C",
    "Lua": "#000080", "Objective-C": "#438EFF", "Cuda": "#3A4E3A", "Dockerfile": "#384D54",
    "HTML/CSS": "#563D7C", "PowerShell": "#012456", "Elixir": "#6E4A7E", "Haskell": "#5E5086",
    "TeX": "#3D6117", "Astro": "#FF5A03", "Dockerfile ": "#384D54",
}

# Trending 抓取的语言页（slug 用于 URL，None 表示全语言总榜）
TRENDING_LANGUAGES = [
    None, "python", "typescript", "javascript", "jupyter-notebook", "go", "rust", "c++",
    "java", "c", "shell", "c#", "html", "swift", "kotlin", "php", "ruby", "vue",
    "svelte", "dart", "zig", "mdx", "dockerfile",
]


# 每个分类用 GitHub Search API 扩充候选池的查询（按 Star 排序取前若干名）
CATEGORY_SEARCHES = {
    "agent": [
        "topic:ai-agents stars:>800",
        "topic:agent stars:>1500",
        "topic:llm-agent stars:>500",
        "topic:multi-agent stars:>500",
        "topic:autonomous-agents stars:>300",
    ],
    "multimodal": [
        "topic:text-to-video stars:>500",
        "topic:text-to-image stars:>1000",
        "topic:stable-diffusion stars:>1500",
        "topic:tts stars:>800",
        "topic:video-generation stars:>400",
        "topic:image-generation stars:>400",
    ],
    "productivity": [
        "topic:ai-writing stars:>200",
        "topic:note-taking stars:>1000",
        "topic:ocr stars:>1500",
        "topic:document-ai stars:>200",
        "topic:chatbot stars:>2000",
        "topic:productivity stars:>500",
    ],
    "devtools": [
        "topic:mcp stars:>1000",
        "topic:coding-agent stars:>400",
        "topic:ai-coding stars:>200",
        "topic:code-assistant stars:>300",
        "topic:copilot stars:>800",
        "topic:developer-tools stars:>1500 ai",
    ],
    "inference": [
        "topic:llm-inference stars:>400",
        "topic:inference stars:>800",
        "topic:quantization stars:>800",
        "topic:llm-serving stars:>200",
        "topic:fine-tuning stars:>500",
        "topic:llm-training stars:>500",
    ],
    "gaming": [
        "topic:game-ai stars:>80",
        "topic:reinforcement-learning stars:>800",
        "topic:minecraft ai stars:>150",
        "topic:game-development ai stars:>400",
        "topic:generative-agents stars:>80",
        "topic:agent game stars:>80",
    ],
    "rag": [
        "topic:rag stars:>400",
        "topic:retrieval-augmented-generation stars:>400",
        "topic:vector-database stars:>800",
        "topic:knowledge-base stars:>600",
        "topic:agent-memory stars:>80",
        "topic:graphrag stars:>150",
    ],
    "learning": [
        "topic:llm stars:>4000",
        "topic:prompt-engineering stars:>1000",
        "topic:awesome-llm stars:>800",
        "topic:ai-courses stars:>500",
        "topic:deep-learning stars:>4000",
        "topic:machine-learning stars:>4000",
    ],
}

# 每个分类每次 Search 取的结果数（按 Star 降序）
SEARCH_PER_PAGE = 25

# 「新星榜」门槛：创建于近 90 天内、总 Star < 5000、近 7 天新增 ≥ 50
NEWSTAR_MAX_AGE_DAYS = 90
NEWSTAR_MAX_STARS = 5000
NEWSTAR_MIN_GAIN = 50
NEWSTAR_BASE_FLOOR = 100  # 涨速分母下限，避免刚建仓库基数过小失真

# 发现「刚创建不久的 AI 新仓库」用的检索式（{since} 会替换成 90 天前的日期）
FRESH_SEARCHES = [
    "topic:ai created:>{since} stars:>80",
    "topic:llm created:>{since} stars:>80",
    "topic:ai-agents created:>{since} stars:>50",
    "topic:stable-diffusion created:>{since} stars:>50",
    "topic:text-to-video created:>{since} stars:>50",
    "topic:machine-learning created:>{since} stars:>100",
]

# 可玩性（是否好玩/好上手）特征：由大模型读 README 后打标
PLAY_FEATURES = [
    {"key": "demo", "name": "有 Demo", "desc": "README 提供可直接在线体验的 Demo / Playground / Hugging Face Space 链接，或本身就是打开即用的网页应用"},
    {"key": "local", "name": "本地可跑", "desc": "提供可安装在自己电脑上使用的软件/工具/库（桌面客户端、CLI、Docker、pip/npm/brew 安装等）"},
    {"key": "free", "name": "免 API Key", "desc": "不申请 API Key、不付费也能使用核心功能（可下载模型本地跑、或用免费额度）"},
    {"key": "ext", "name": "扩展 / MCP", "desc": "形态是浏览器扩展、IDE 插件、MCP 服务/客户端、CLI 命令行工具之一"},
    {"key": "app", "name": "完整应用", "desc": "面向终端用户的完整应用（网页界面、桌面软件、聊天客户端等），而不只是给开发者调用的 SDK 或教程"},
    {"key": "zh", "name": "支持中文", "desc": "界面或文档支持中文，或专门针对中文场景优化"},
]
PLAY_FEATURE_KEYS = [f["key"] for f in PLAY_FEATURES]

# Trending 预筛关键词（粗筛 AI 相关仓库，之后由大模型二次确认）
AI_KEYWORDS_PATTERN = (
    r"\b(ai|llm|llms|gpt|agents?|agentic|rag|langchain|langgraph|autogen|crewai|diffusion|"
    r"stable-diffusion|comfyui|mcp|model context protocol|deep learning|machine learning|"
    r"transformer|neural|embeddings?|vector|chatbot|copilot|prompts?|fine-tun\w*|vllm|inference|"
    r"ollama|llama|qwen|whisper|tts|speech|voice|text-to-video|text-to-image|image generation|"
    r"video generation|multimodal|openai|anthropic|claude|gemini|deepseek|huggingface|hugging face|"
    r"chatgpt|sora|text generation|text-generation|computer vision|nlp|ocr|avatar|generative|"
    r"reinforcement learning|game ai|local ai|ai-powered|knowledge base|vector database|"
    r"neural network|skills|openclaw|dify|n8n|aigc)\b"
)

# 未配置 LLM 或调用失败时的规则分类兜底：按关键词命中顺序归类
RULE_CATEGORY_KEYWORDS = [
    ("learning", ["awesome", "tutorial", "course", "book", "guide", "cookbook", "learn", "interview", "教程", "课程", "学习"]),
    ("rag", ["rag", "retrieval", "vector", "embedding", "memory", "knowledge base", "graphrag", "知识库", "检索"]),
    ("gaming", ["game", "gaming", "minecraft", "npc", "reinforcement learning", "unity", "godot", "游戏"]),
    ("inference", ["inference", "serving", "quantization", "quantize", "fine-tun", "training", "vllm", "llama.cpp", "gguf", "runtime", "推理", "微调", "量化"]),
    ("multimodal", ["image", "video", "audio", "voice", "speech", "tts", "diffusion", "music", "avatar", "talking", "图像", "视频", "语音", "音频"]),
    ("productivity", ["note", "writing", "pdf", "ocr", "office", "document", "chat ui", "chatbot", "webui", "web ui", "笔记", "文档"]),
    ("devtools", ["code", "coding", "cli", "ide", "editor", "mcp", "copilot", "developer", "编程", "代码"]),
    ("agent", ["agent", "workflow", "automation", "智能体", "自动化"]),
]
