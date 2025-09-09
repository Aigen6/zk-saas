# Blockscanner-NATS事件处理E2E测试

本测试套件验证从Blockscanner发送NATS消息到事件处理、数据库存储和Webhook通知的完整流程。

## 🎯 测试目标

1. **事件接收验证**: 确认NATS事件是否正确接收
2. **数据库写入验证**: 确认事件是否正确写入到记录表
3. **Webhook推送验证**: 确认是否正确推送了Webhook通知
4. **去重机制验证**: 确认重复事件是否被正确过滤
5. **批量处理验证**: 确认批量事件是否正确处理

## 📁 测试文件结构

```
4-blockscanner-nats-e2e/
├── blockscanner-event-processor-test.js     # 事件处理器核心功能测试
├── event-webhook-integration-test.js        # 事件-Webhook集成测试
├── run-blockscanner-nats-tests.sh          # 测试运行脚本
└── README.md                                # 本文档
```

## 🔧 前置条件

### 必要服务

1. **NATS服务器** (端口 4222)
   ```bash
   nats-server -js
   ```

2. **PostgreSQL数据库** (端口 5432)
   ```bash
   # 确保数据库 'zk_saas' 存在且可连接
   pg_isready -h localhost -p 5432
   ```

3. **SaaS API服务** (端口 3000)
   ```bash
   cd ../../saas
   npm start
   ```

### 配置文件

需要先运行企业注册测试生成配置文件：
```bash
cd ../2-b-side-e2e/2.4-b-side-tools/
node full-workflow-test.js
```

这将生成 `shared-enterprise-config.json` 文件。

### Node.js依赖

```bash
cd ../
npm install
```

## 🚀 运行测试

### 快速运行

```bash
./run-blockscanner-nats-tests.sh
```

### 单独运行测试

1. **事件处理器测试**:
   ```bash
   node blockscanner-event-processor-test.js
   ```

2. **事件-Webhook集成测试**:
   ```bash
   node event-webhook-integration-test.js
   ```

## 📋 测试用例详情

### 测试1: 事件处理器核心功能

**文件**: `blockscanner-event-processor-test.js`

**测试内容**:
- Transfer事件处理和数据库写入
- WalletFundsCollected事件处理和数据库写入
- 事件去重机制验证
- 批量事件处理验证
- 事件处理统计信息API验证

**验证点**:
- 事件数据正确解析
- 数据库字段正确映射
- 唯一索引去重生效
- 批量处理性能正常
- 统计API返回准确数据

### 测试2: 事件-Webhook集成

**文件**: `event-webhook-integration-test.js`

**测试内容**:
- Transfer事件接收和数据库写入验证
- 充值事件Webhook通知验证
- WalletFundsCollected事件和Webhook验证
- 批量事件处理和Webhook验证

**验证点**:
- 事件成功写入数据库
- Webhook通知正确触发
- Webhook内容格式正确
- 批量处理Webhook正常

## 📊 测试报告

测试完成后会生成详细的JSON报告文件：

- `blockscanner-nats-e2e-report-[timestamp].json`
- `event-webhook-integration-report-[timestamp].json`

报告包含：
- 测试执行时间
- 每个测试用例的详细结果
- 数据库记录信息
- Webhook接收统计
- 错误详情（如有）

## 🔍 测试数据

### 测试用的链和代币

- **测试链**: BSC测试网 (chainId: 97)
- **USDT合约**: `0x337610d27c682E347C9cD60BD4b3b107C9d34dDd`
- **BNB原生代币**: `0x0000000000000000000000000000000000000000`

### 测试事件格式

**Transfer事件**:
```json
{
  "chainId": "97",
  "blockNumber": 12345678,
  "logIndex": 0,
  "txHash": "test_0x...",
  "tokenAddress": "0x337610d27c682E347C9cD60BD4b3b107C9d34dDd",
  "fromAddress": "0xtest...",
  "toAddress": "0xtest...",
  "amount": "1500000000000000000",
  "gasPrice": "20000000000",
  "gasUsed": "21000"
}
```

**WalletFundsCollected事件**:
```json
{
  "chainId": "97",
  "blockNumber": 12345678,
  "logIndex": 1,
  "txHash": "test_0x...",
  "walletAddress": "0xtest...",
  "collectorAddress": "0xtest...",
  "tokenAddress": "0x337610d27c682E347C9cD60BD4b3b107C9d34dDd",
  "amount": "5000000000000000000",
  "gasPrice": "25000000000",
  "gasUsed": "85000"
}
```

## 🛠️ 故障排除

### 常见问题

1. **NATS连接失败**
   ```
   ❌ NATS连接失败: Error: connect ECONNREFUSED 127.0.0.1:4222
   ```
   **解决**: 启动NATS服务器 `nats-server -js`

2. **数据库连接失败**
   ```
   ❌ 数据库连接失败: Error: connect ECONNREFUSED 127.0.0.1:5432
   ```
   **解决**: 启动PostgreSQL服务并确保数据库存在

3. **SaaS API不可访问**
   ```
   ❌ SaaS服务连接失败: Error: connect ECONNREFUSED 127.0.0.1:3000
   ```
   **解决**: 启动SaaS服务 `cd ../../saas && npm start`

4. **企业配置文件缺失**
   ```
   ❌ 无法加载企业配置: ENOENT: no such file or directory
   ```
   **解决**: 运行企业注册测试生成配置文件

5. **Webhook未收到**
   - 检查企业Webhook配置是否正确
   - 确认测试地址是否匹配用户钱包
   - 增加等待时间

### 调试模式

设置环境变量启用详细日志：
```bash
export DEBUG=true
export NODE_ENV=test
node blockscanner-event-processor-test.js
```

### 数据库查询

手动检查测试数据：
```sql
-- 查看Transfer事件
SELECT * FROM asset_transfer_events WHERE tx_hash LIKE 'test_%';

-- 查看WalletFundsCollected事件
SELECT * FROM wallet_funds_collected_events WHERE tx_hash LIKE 'test_%';
```

## 📈 性能基准

### 预期性能指标

- **单个事件处理**: < 100ms
- **批量事件处理**: < 500ms (5个事件)
- **数据库写入**: < 50ms
- **Webhook推送**: < 2秒

### 测试环境要求

- **内存**: 至少512MB可用内存
- **CPU**: 至少双核处理器
- **网络**: 本地回环正常
- **磁盘**: 至少100MB可用空间

## 🔄 持续集成

### GitHub Actions

```yaml
name: Blockscanner-NATS E2E Tests

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:13
        env:
          POSTGRES_PASSWORD: password
          POSTGRES_DB: zk_saas
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
      nats:
        image: nats:latest
        options: >-
          --health-cmd "nats-server --help"
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
    
    steps:
      - uses: actions/checkout@v2
      - name: Setup Node.js
        uses: actions/setup-node@v2
        with:
          node-version: '18'
      - name: Install dependencies
        run: npm install
      - name: Run Blockscanner-NATS E2E tests
        run: ./e2e-tests/4-blockscanner-nats-e2e/run-blockscanner-nats-tests.sh
```

## 📞 支持

如遇到问题，请检查：

1. **日志文件**: 查看SaaS服务日志
2. **测试报告**: 查看生成的JSON报告文件
3. **数据库状态**: 检查事件表中的数据
4. **网络连接**: 确保所有服务端口可访问

---

**最后更新**: 2025年1月  
**维护者**: ZK SaaS团队

