<div align="center">

<img src="docs/art/icon.svg" alt="LUMA" width="92" />

# 一起参与 LUMA 💗

很高兴在这里见到你。LUMA 是一个关于 **陪伴与身心健康** 的项目——
我们如何构建它，和最终构建出什么同样重要。

</div>

---

## 🌱 首先：项目理念

所有贡献都需要遵守 LUMA 的 **核心原则**：

1. **Offline-first（离线优先）** —— 没有网络也必须能正常使用。
2. **不用数值制造焦虑** —— 宠物的状态通过光线、天气、动画被 *感受到*，而不是把生硬数字摆在屏幕上。
3. **不制造负罪感，不操纵用户** —— 宠物永远不会说“你抛弃了我”之类的话，拒绝任何 *dark patterns*。
4. **隐私优先** —— 数据属于用户：保存在本地、可导出、可删除。
5. **伦理内置** —— LUMA **不是** 心理治疗或医疗诊断工具。[Safety Layer](docs/07-SAFETY-LAYER.md) 是全部 AI 输入输出的必需环节，我们始终鼓励真实的人际连接和寻求专业帮助。

> 如果一个功能很有趣，但违背了以上任何一条原则，它 **不会进入项目**。🙏

---

## 🙋 你可以怎样贡献

| 类型 | 你可以做什么 |
|------|--------------|
| 🐛 **Bug** | 提交 [Issue](https://github.com/jalin41/luma/issues)，描述复现步骤、你期望的结果以及实际发生了什么。 |
| 💡 **想法 / 新功能** | 提交 Issue 说明方案，并讲清楚 *为什么* 值得做（它服务了哪种陪伴或自我照顾场景）。 |
| 💻 **代码** | 寻找带 `good first issue` 或 `help wanted` 标签的 Issue，留言认领即可开始。 |
| 🎨 **美术 / 角色** | 制作一个 **角色包或精灵包（sprite-pack）**（见下文）。 |
| 🌍 **翻译 / 无障碍** | 中文、English 都可以继续完善；欢迎无障碍、读屏、色觉友好等改进。 |
| 📖 **文档** | 完善 [`docs/`](docs/) 里的文档、示例和截图，同样非常有价值。 |

---

## 🎨 创作角色和精灵图（Plugin Engine）

LUMA 支持 **通过插件扩展** —— 添加内容不需要修改核心引擎。
详见 [docs/15-ARTE-PIPELINE-HIBRIDO.md](docs/15-ARTE-PIPELINE-HIBRIDO.md)。

**第一层 —— 矢量角色：** 向 [`packages/characters`](packages/characters) 的生成器添加角色。
每个角色包含 id、名字、物种、类别、性格、台词（不带负罪感！）、生态和进化分支。

**第二层 —— 精致立绘 / 精灵图：** 在 Plugin Engine 中注册一个 `sprite-pack`。
示例清单：

```jsonc
{
  "id": "luma-sprites",
  "kind": "sprite-pack",
  "name": "LUMA 精灵包",
  "version": "1.0.0",
  "license": "CC-BY-4.0",          // 美术资源必须填写，会记录到 NOTICE
  "data": {
    "sprites": [
      { "characterId": "luma", "frames": { "idle": "luma_idle.png", "happy": "luma_happy.png" } }
    ]
  }
}
```

✅ 当角色存在对应精灵图时，`PetView` 会优先使用它；不存在时会 **自动回退到矢量渲染**，
所以不会破坏任何现有内容。标准画布尺寸：**120×120**，脚底对齐画布底部。

> ⚖️ 任何美术资源都必须附带 **明确的许可证**。请只上传你自己创作或拥有兼容授权的内容。
> 所有复用内容都会在 [NOTICE](NOTICE) 中注明来源与署名。

---

## 🛠️ 开发环境

```bash
# 1. 前置要求：Node 18+、pnpm 9+、Rust (rustup)，可选 Ollama
pnpm install

# 2. 启动桌面端
pnpm --filter @luma/desktop tauri dev

# 3. 提交前需要全部通过：
pnpm -r typecheck
pnpm -r test
pnpm --filter @luma/desktop build
```

### 项目结构
- `packages/shared` — 共享类型和契约（无 I/O）。
- `packages/core` — **纯函数领域引擎**（无框架、无网络），承载业务规则和单元测试。
- `packages/characters` — 角色目录 + SVG 渲染器。
- `apps/desktop` — 桌面端 UI（React + Zustand + Tailwind）+ Tauri。
- `apps/web` — Next.js 官网。
- `apps/api` — 可选本地同步 API。

---

## ✅ 代码规范

- **严格 TypeScript** —— 避免不必要的 `any`；提交前运行 `pnpm -r typecheck`。
- **`core` 里的引擎保持纯净** —— 不写 `fetch`、不碰 `localStorage`、不依赖 React。接收数据、返回决策，这样才可测试、可复用。
- **有业务规则就要有测试** —— `core` 的新逻辑请配套 Vitest 测试，保持测试全部通过（当前 **262 个测试**）。
- **保持确定性** —— 角色生成、世界、钓鱼等逻辑使用 seed；相同输入 → 相同输出。
- **注释简洁，说明“为什么”** —— 与所在文件语言风格保持一致。
- **代码风格** —— 使用 Prettier；修改后可以运行 `pnpm exec prettier --write .`。

---

## 🔀 Pull Request 流程

1. **Fork** 项目并创建分支：`git checkout -b feat/your-idea`
2. 使用清晰的提交信息（推荐 [Conventional Commits](https://www.conventionalcommits.org/) —— `feat:`, `fix:`, `docs:` 等）。
3. 确保 **typecheck + test + build 全部通过**。
4. 提交 PR 时说明：*改了什么*、*为什么改*、以及 *如何验证*。截图或 GIF 会非常有帮助。
5. 小而聚焦的 PR 更容易被快速审阅。🙂

---

## 🛟 行为准则

请保持友善——这和项目的气质很搭。我们不接受骚扰、仇恨言论或任何形式的不尊重。
在涉及心理健康等敏感内容时，请加倍注意边界和同理心，不提供医疗或诊断建议。

---

## 📜 许可证

代码基于 **MIT License**。英文原文见 [LICENSE](LICENSE)，
中文参考翻译见 [LICENSE.zh-CN.md](LICENSE.zh-CN.md)（如与英文原文有差异，以英文原文为准）。

---

<div align="center">
<sub>感谢你和我们一起照顾 LUMA。🌙</sub>
</div>
