# 🏢 ZK SaaS - 隐私收付款系统

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js Version](https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen.svg)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-4.9+-blue.svg)](https://www.typescriptlang.org/)

ZK SaaS 是一个基于零知识证明的企业级隐私收付款系统，提供完整的 SaaS 服务，包括智能合约、后端 API、前端管理界面和自动化测试。

## 🎯 项目概述

### 核心功能

- 🔐 **隐私保护**: 基于零知识证明的隐私收付款
- 🏢 **企业管理**: 完整的企业账户创建和管理系统
- 💰 **智能钱包**: 自动化的企业钱包部署和管理
- 🔄 **多链支持**: 支持以太坊、BSC、Polygon等多条区块链
- 📊 **实时监控**: 区块链交易监控和状态跟踪
- 🛡️ **安全审计**: 完整的操作审计和日志记录

### 技术架构

- **智能合约**: Solidity + Hardhat
- **后端服务**: TypeScript + Express + PostgreSQL
- **区块链交互**: Ethers.js + Web3.js
- **消息队列**: NATS
- **测试框架**: Jest + E2E 自动化测试

## 📁 项目结构

```
zk_saas/
├── 📁 contracts/              # 智能合约
│   ├── contracts/            # Solidity合约源码
│   ├── scripts/             # 部署脚本
│   ├── artifacts/           # 编译产物
│   └── hardhat.config.js    # Hardhat配置
├── 📁 saas/                  # SaaS后端服务
│   ├── src/                 # TypeScript源码
│   ├── dist/                # 编译产物
│   ├── package.json         # 依赖配置
│   └── tsconfig.json        # TS配置
├── 📁 b-side-examples/      # B端用户集成示例
│   ├── 1-basic-integration/ # 基础集成示例
│   ├── 4-utilities/        # 工具类和辅助函数
│   ├── config/             # 配置文件
│   └── README.md           # 使用文档
├── 📁 e2e-tests/            # 端到端测试
│   ├── 1-admin-initialization/ # 管理员初始化
│   ├── 2-b-side-e2e/       # B端业务测试
│   └── 3-admin-e2e/        # 管理端测试
├── 📁 zksdk/                # ZK SDK工具包 (Git子模块)
├── 📄 ENTERPRISE_CREATION_GUIDE.md  # 企业创建指南
├── 📄 SAAS_BLOCKSCANNER_CONFIG.md   # 区块链扫描配置
└── 📄 paymaster-api.md      # API文档
```

## 🚀 快速开始

### 环境要求

- Node.js >= 18.0.0
- PostgreSQL >= 12
- Redis >= 6.0
- NATS Server

### 1. 安装依赖

```bash
# 克隆仓库（包含子模块）
git clone --recursive <repository-url>
cd zk_saas

# 如果已经克隆了仓库，初始化子模块
git submodule update --init --recursive

# 安装合约依赖
cd contracts
npm install

# 安装SaaS服务依赖
cd ../saas
pnpm install

# 安装E2E测试依赖
cd ../e2e-tests
npm install

# 安装ZK SDK依赖
cd ../zksdk
npm install
```

### 2. 环境配置

```bash
# 配置SaaS服务环境变量
cd saas
cp env.example .env
# 编辑 .env 文件设置数据库连接等配置

# 配置区块链扫描器
cd ..
cp saas-blockscanner-config.yaml.example saas-blockscanner-config.yaml
# 编辑配置文件
```

### 3. 启动服务

```bash
# 启动NATS服务
./start-nats.sh

# 启动SaaS后端服务
cd saas
pnpm run dev

# 部署智能合约（另一个终端）
cd contracts
npm run deploy
```

### 4. 运行测试

```bash
# 运行E2E测试
cd e2e-tests
npm test

# 或使用快速启动脚本
./run-e2e.sh
```

## 📚 文档

- [📖 企业创建指南](./ENTERPRISE_CREATION_GUIDE.md)
- [⚙️ 区块链扫描配置](./SAAS_BLOCKSCANNER_CONFIG.md)
- [🔌 API接口文档](./paymaster-api.md)
- [🧪 E2E测试说明](./e2e-tests/README.md)
- [💼 B端用户集成示例](./b-side-examples/README.md)

## 💼 B端用户集成

### 快速开始

```bash
# 进入B端集成示例目录
cd b-side-examples

# 快速环境设置
./quick-start.sh

# 启动交互式示例菜单
npm start
```

### 主要功能

- ✅ **企业注册和认证管理**
- ✅ **充值地址生成和管理**
- ✅ **支付订单创建和处理**
- ✅ **提现申请和状态监控**
- ✅ **自动归集和批量操作**
- ✅ **Webhook集成和实时通知**

### 示例类别

- **基础集成示例**: 展示核心功能的基本用法
- **高级功能示例**: 展示高级特性和配置
- **完整工作流示例**: 展示真实业务场景的集成
- **工具和配置**: 辅助工具和配置管理

详细使用说明请查看 [B端用户集成示例文档](./b-side-examples/README.md)

## 🧪 测试

### 单元测试

```bash
cd saas
pnpm test
```

### 集成测试

```bash
cd e2e-tests
npm run test:integration
```

### 端到端测试

```bash
cd e2e-tests
./run-e2e.sh
```

## 🔧 开发

### 开发环境启动

```bash
# 启动开发服务器
cd saas
pnpm run dev

# 监听文件变化自动重启
pnpm run dev:watch
```

### 构建生产版本

```bash
cd saas
pnpm run build
pnpm start
```

### 子模块管理

```bash
# 更新子模块到最新版本
git submodule update --remote zksdk

# 更新所有子模块
git submodule update --remote

# 检查子模块状态
git submodule status
```

## 🏗️ 部署

### Docker部署

```bash
# 构建镜像
docker build -t zk-saas .

# 运行容器
docker-compose up -d
```

### 传统部署

1. 配置生产环境变量
2. 构建项目：`pnpm run build`
3. 启动服务：`pnpm start`
4. 配置反向代理（Nginx）

## 🔐 安全

- ✅ 所有API接口都有认证和授权
- ✅ 敏感数据加密存储
- ✅ 完整的操作审计日志
- ✅ 私钥安全管理
- ✅ 多层安全防护

## 📈 监控

- 📊 实时交易监控
- 🚨 异常告警机制
- 📝 详细的日志记录
- 📈 性能指标监控

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！

1. Fork 项目
2. 创建功能分支：`git checkout -b feature/amazing-feature`
3. 提交更改：`git commit -m 'Add amazing feature'`
4. 推送分支：`git push origin feature/amazing-feature`
5. 提交 Pull Request

## 📄 许可证

本项目采用 MIT 许可证 - 查看 [LICENSE](LICENSE) 文件了解详情。

## 🙋‍♂️ 支持

如有问题，请通过以下方式联系：

- 📧 Email: support@zkpay.network
- 🐛 Issues: [GitHub Issues](https://github.com/QuantrixLab/zk-saas/issues)
- 📖 文档: [项目文档](https://docs.zkpay.network)

---

**ZK SaaS Team** - 致力于构建更安全、更私密的区块链支付解决方案 🚀
