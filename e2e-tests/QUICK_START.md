# 🚀 E2E测试快速启动指南

## ⚡ 一键启动

```bash
# 1. 进入E2E测试目录
cd /Users/qizhongzhu/zk_saas/e2e-tests

# 2. 安装依赖
npm install

# 3. 启动SaaS服务（新终端）
cd /Users/qizhongzhu/zk_saas/saas && npm run dev

# 4. 检查环境状态
npm run status

# 5. 交互式选择测试阶段
bash run-e2e.sh
# 或使用: npm run test:interactive
```

## 🎮 交互式测试流程

### 首次运行（需要初始化）
```bash
bash run-e2e.sh
```
脚本会询问：
- 🔧 是否执行管理员系统初始化？[y/n, 默认: y]
- 🏢 是否执行B端用户业务流程测试？[y/n, 默认: y]  
- 🔐 是否执行管理端审批功能测试？[y/n, 默认: y]
- 📊 是否生成最终测试报告？[y/n, 默认: y]

### 后续运行（已初始化）
```bash
bash run-e2e.sh
```
脚本会显示：
- ✅ 检测到系统已初始化，将跳过初始化阶段
- 然后询问是否执行B端和管理端测试

## 📋 快捷命令

### 🔍 状态检查
```bash
npm run status                    # 检查整体环境状态
```

### 🚀 测试执行
```bash
# 交互式测试（推荐）
npm run test:interactive          # 交互式选择测试阶段
bash run-e2e.sh                  # 同上

# 自动化测试
npm run test:all                  # 非交互模式，执行所有测试
npm run test:init                 # 仅执行初始化
npm run test:b-side               # 仅执行B端测试
npm run test:admin                # 仅执行管理端测试

# 强制重新初始化
npm run force-init                # 强制重新初始化（覆盖现有）
```

### 🏢 企业管理
```bash
npm run enterprise:register       # 注册单个企业
npm run enterprise:batch          # 批量注册企业
```

### 📊 监控工具
```bash
npm run monitor:deposits          # 启动充值监听器
npm run monitor:balance           # 启动余额检查器
npm run monitor:events            # 启动事件监听器
```

### 🎯 业务模拟
```bash
npm run simulate:collection       # 运行归集模拟器
npm run simulate:withdrawal       # 运行提现模拟器
npm run workflow:full             # 完整业务流程测试
npm run workflow:concurrent       # 并发性能测试
```

### 🔐 管理端测试
```bash
npm run admin:login-test          # 管理员登录测试
npm run admin:approval-test       # 地址审批测试
```

## 📋 分步执行

### 步骤1：环境检查和初始化
```bash
# 检查当前状态
npm run status

# 首次运行需要初始化
npm run test:init

# 或手动执行初始化步骤
node 1-admin-initialization/admin-bootstrap.js
# 执行生成的SQL（需要手动）
# psql -d paymaster_saas -f 1-admin-initialization/admin-init.sql
node 1-admin-initialization/factory-deployment.js
```

### 步骤2：B端用户测试
```bash
# 企业注册
node 2-b-side-e2e/2.4-b-side-tools/enterprise-register.js single

# 完整业务流程
node 2-b-side-e2e/2.4-b-side-tools/full-workflow-test.js 1

# 启动监控器（后台运行）
node 2-b-side-e2e/2.1-address-monitor/deposit-monitor.js &
node 2-b-side-e2e/2.1-address-monitor/balance-checker.js &

# 运行模拟器
node 2-b-side-e2e/2.2-collection-simulator/auto-collection.js
node 2-b-side-e2e/2.3-withdrawal-simulator/withdrawal-request.js
```

### 步骤3：管理端测试
```bash
# 管理员登录和权限测试
node 3-admin-e2e/admin-login-test.js

# 地址审批测试
node 3-admin-e2e/address-approval-test.js full
```

## 🎯 核心测试场景

### 1. 管理员系统 👑
- ✅ 管理员账户创建和认证
- ✅ 不同角色权限验证
- ✅ Factory合约部署
- ✅ 系统配置管理

### 2. B端企业流程 🏢
- ✅ 企业注册（去中心化，即注即用）
- ✅ API密钥管理
- ✅ 充值地址生成
- ✅ 自动归集配置
- ✅ 提现申请处理
- ✅ 支付订单创建

### 3. 管理端审批 🔐
- ✅ 收款地址审批流程
- ✅ 区块链签名验证
- ✅ 审计日志查询
- ✅ 权限边界测试

### 4. 区块链集成 ⛓️
- ✅ BSC网络连接
- ✅ 合约事件监听
- ✅ 充值监控
- ✅ 余额检查
- ✅ 交易验证

## 📊 测试数据

### 默认测试账户
- **超级管理员**: `super_admin` / `Admin123!@#`
- **地址审批员**: `address_approver` / `Approver123!`
- **只读管理员**: `read_only_admin` / `Readonly123!`

### 测试网络
- **BSC测试网**: Chain ID 714, EVM ID 97
- **BSC主网**: Chain ID 714, EVM ID 56

### 测试代币
- **BNB**: 原生代币
- **USDT**: 0x337610d27c682E347C9cD60BD4b3b107C9d34dDd (测试网)

## 🔧 故障排除

### 常见问题

1. **SaaS服务连接失败**
   ```bash
   # 检查服务状态
   curl http://localhost:3000/api/external/health
   
   # 启动服务
   cd /Users/qizhongzhu/zk_saas/saas && npm run dev
   ```

2. **数据库连接问题**
   ```bash
   # 检查PostgreSQL
   brew services list | grep postgresql
   
   # 启动数据库
   brew services start postgresql
   ```

3. **权限错误**
   ```bash
   # 重新初始化管理员
   node 1-admin-initialization/admin-bootstrap.js
   
   # 执行SQL
   psql -d paymaster_saas -f 1-admin-initialization/admin-init.sql
   ```

4. **网络连接问题**
   - 检查BSC RPC节点状态
   - 尝试切换到其他RPC URL
   - 确认网络配置正确

## 📈 性能基准

### 预期性能指标
- **企业注册**: < 2秒
- **地址生成**: < 1秒
- **配置更新**: < 1秒
- **查询操作**: < 500ms
- **批量操作**: < 100ms/项

### 并发测试
- **最大并发**: 10个企业同时操作
- **批量处理**: 50个地址/批次
- **压力测试**: 100个提现申请

## 🎮 交互式测试

### 手动测试模式
```bash
# 启动监控器（保持运行）
node 2-b-side-e2e/2.1-address-monitor/deposit-monitor.js

# 在另一个终端执行业务操作
node 2-b-side-e2e/2.4-b-side-tools/enterprise-register.js single
```

### 调试模式
```bash
# 启用详细日志
export DEBUG=true
export LOG_LEVEL=debug

# 运行特定测试
node 3-admin-e2e/address-approval-test.js create
```

## 📞 支持

- **技术支持**: ZKPay Team
- **文档版本**: 2025年1月21日
- **测试网络**: BSC Testnet/Mainnet
- **依赖版本**: Node.js 18+, npm 8+
