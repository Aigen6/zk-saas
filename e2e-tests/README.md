# Paymaster SaaS E2E测试套件

## 📋 概述

这是Paymaster SaaS系统的端到端测试套件，用于验证整个系统的功能完整性和稳定性。测试覆盖管理员初始化、B端用户业务流程、管理端审批功能等核心场景。

## 🏗️ 目录结构

```
e2e-tests/
├── 1-admin-initialization/          # 管理员初始化
│   ├── admin-bootstrap.js          # 管理员账户初始化
│   ├── factory-deployment.js       # Factory合约部署
│   └── bootstrap-result.json       # 初始化结果（自动生成）
│
├── 2-b-side-e2e/                  # B端用户E2E测试
│   ├── 2.1-address-monitor/       # 地址监听模拟器
│   │   ├── deposit-monitor.js      # 充值监听
│   │   ├── balance-checker.js      # 余额检查
│   │   └── event-listener.js       # 区块链事件监听
│   │
│   ├── 2.2-collection-simulator/  # 归集模拟器
│   │   └── auto-collection.js      # 自动归集执行
│   │
│   ├── 2.3-withdrawal-simulator/  # 提现模拟器
│   │   └── withdrawal-request.js   # 提现申请
│   │
│   └── 2.4-b-side-tools/          # B端用户测试工具
│       ├── enterprise-register.js # 企业注册
│       ├── full-workflow-test.js  # 完整流程测试
│       └── enterprise-credentials.json # 企业凭证（自动生成）
│
├── 3-admin-e2e/                   # 管理端用户E2E测试
│   ├── admin-login-test.js         # 管理员登录测试
│   └── address-approval-test.js    # 地址审批测试
│
├── config/                        # 测试配置
│   ├── bsc-testnet.json           # BSC测试网配置
│   ├── bsc-mainnet.json           # BSC主网配置
│   └── test-config.js             # 通用测试配置
│
├── utils/                         # 测试工具
│   ├── api-client.js              # SaaS API客户端
│   ├── blockchain-utils.js        # 区块链工具
│   ├── crypto-utils.js            # 加密工具
│   └── test-helpers.js            # 测试助手
│
├── package.json                   # 项目依赖
├── run-e2e.sh                    # 完整E2E测试脚本
└── README.md                     # 本文件
```

## 🚀 快速开始

### 1. 安装依赖

```bash
cd /Users/qizhongzhu/zk_saas/e2e-tests
npm install
```

### 2. 配置环境变量

```bash
# 设置测试网络
export TEST_NETWORK="bsc-testnet"  # 或 "bsc-mainnet"

# 设置SaaS API地址
export SAAS_API_URL="http://localhost:3000/api/external"

# 设置管理员BSC地址（可选）
export MASTER_OPERATOR_BSC_ADDRESS="0x你的管理员地址"
```

### 3. 启动SaaS服务

```bash
cd /Users/qizhongzhu/zk_saas/saas
npm run dev
```

### 4. 运行完整E2E测试

```bash
# 运行所有测试
bash run-e2e.sh

# 或分阶段运行
bash run-e2e.sh --admin-only    # 仅管理员测试
bash run-e2e.sh --b-side-only   # 仅B端测试
```

## 📖 详细使用说明

### 阶段1：管理员初始化

#### 1.1 管理员账户初始化
```bash
node 1-admin-initialization/admin-bootstrap.js
```
- 创建3个不同角色的管理员账户
- 生成密码哈希和测试Token
- 输出SQL初始化脚本

#### 1.2 Factory合约部署
```bash
node 1-admin-initialization/factory-deployment.js
```
- 使用管理员权限部署GlobalWalletFactory合约
- 验证部署状态
- 更新网络配置文件

### 阶段2：B端用户E2E测试

#### 2.1 地址监听模拟器
```bash
# 充值监听
node 2-b-side-e2e/2.1-address-monitor/deposit-monitor.js

# 余额检查
node 2-b-side-e2e/2.1-address-monitor/balance-checker.js

# 事件监听
node 2-b-side-e2e/2.1-address-monitor/event-listener.js
```

#### 2.2 归集模拟器
```bash
node 2-b-side-e2e/2.2-collection-simulator/auto-collection.js
```

#### 2.3 提现模拟器
```bash
node 2-b-side-e2e/2.3-withdrawal-simulator/withdrawal-request.js
```

#### 2.4 B端工具
```bash
# 企业注册
node 2-b-side-e2e/2.4-b-side-tools/enterprise-register.js single

# 批量注册
node 2-b-side-e2e/2.4-b-side-tools/enterprise-register.js batch 5

# 完整流程测试
node 2-b-side-e2e/2.4-b-side-tools/full-workflow-test.js 1  # 完整流程
node 2-b-side-e2e/2.4-b-side-tools/full-workflow-test.js 2  # 并发测试
node 2-b-side-e2e/2.4-b-side-tools/full-workflow-test.js 3  # 两者都运行
```

### 阶段3：管理端E2E测试

#### 3.1 管理员功能测试
```bash
# 登录和权限测试
node 3-admin-e2e/admin-login-test.js

# 地址审批测试
node 3-admin-e2e/address-approval-test.js full           # 完整流程
node 3-admin-e2e/address-approval-test.js stress 10     # 压力测试
```

## 🔧 配置说明

### 网络配置

#### BSC测试网 (`config/bsc-testnet.json`)
- Chain ID: 714 (SLIP44)
- EVM Chain ID: 97
- RPC: https://data-seed-prebsc-1-s1.binance.org:8545/
- 浏览器: https://testnet.bscscan.com
- 水龙头: https://testnet.binance.org/faucet-smart

#### BSC主网 (`config/bsc-mainnet.json`)
- Chain ID: 714 (SLIP44)
- EVM Chain ID: 56
- RPC: https://bsc-dataseed.binance.org/
- 浏览器: https://bscscan.com
- ⚠️ **需要真实BNB作为Gas费**

### 测试数据配置

所有测试使用的默认数据在 `config/test-config.js` 中定义：
- 企业信息模板
- 用户数据模板
- 订单数据模板
- 提现数据模板

## 📊 测试报告

### 自动生成的报告文件

1. **管理员初始化报告**
   - `1-admin-initialization/bootstrap-result.json`
   - `1-admin-initialization/factory-deployment-result.json`

2. **B端测试报告**
   - `2-b-side-e2e/2.4-b-side-tools/test-report-*.json`
   - `2-b-side-e2e/2.1-address-monitor/balance-history-*.json`

3. **管理端测试报告**
   - `3-admin-e2e/admin-test-report-*.json`
   - `3-admin-e2e/address-approval-report-*.json`

4. **最终汇总报告**
   - `test-reports/final-report-*.json`

### 报告内容

每个报告包含：
- 测试时间戳
- 网络配置信息
- 测试步骤详情
- 成功/失败统计
- 错误信息记录
- 性能数据

## 🛠️ 故障排除

### 常见问题

1. **SaaS服务不可用**
   ```bash
   # 确保SaaS服务正在运行
   cd /Users/qizhongzhu/zk_saas/saas
   npm run dev
   ```

2. **数据库连接失败**
   ```bash
   # 检查PostgreSQL服务状态
   brew services list | grep postgresql
   
   # 启动PostgreSQL
   brew services start postgresql
   ```

3. **BSC网络连接失败**
   - 检查网络配置中的RPC URL
   - 确认网络连接正常
   - 尝试切换到其他RPC节点

4. **Gas费不足**
   - BSC测试网：使用水龙头获取测试BNB
   - BSC主网：确保账户有足够的真实BNB

5. **权限错误**
   - 确保已运行管理员初始化脚本
   - 检查数据库中管理员账户是否正确创建
   - 验证JWT Token是否有效

### 调试模式

设置环境变量启用详细日志：
```bash
export DEBUG=true
export LOG_LEVEL=debug
```

### 清理测试数据

```bash
# 清理所有生成的测试文件
find . -name "test-report-*.json" -delete
find . -name "*-result.json" -delete
find . -name "balance-history-*.json" -delete
```

## 🎯 测试场景覆盖

### 功能测试
- ✅ 企业注册和认证
- ✅ API密钥管理
- ✅ 充值地址生成
- ✅ 自动归集配置
- ✅ 提现申请处理
- ✅ 支付订单创建
- ✅ 管理员审批流程

### 性能测试
- ✅ 并发用户测试
- ✅ 批量操作测试
- ✅ 压力测试
- ✅ 响应时间测试

### 安全测试
- ✅ 权限边界测试
- ✅ 签名验证测试
- ✅ Token有效性测试
- ✅ 审计日志测试

### 集成测试
- ✅ 区块链交互测试
- ✅ Webhook通知测试
- ✅ 数据库一致性测试
- ✅ 跨模块协作测试

## 📞 支持

如有问题，请联系：
- 技术支持：ZKPay Team
- 文档更新：2025年1月21日
