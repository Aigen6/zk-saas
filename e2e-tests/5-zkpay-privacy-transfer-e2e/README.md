# ZKPay隐私转账E2E测试

本目录包含ZKPay隐私转账功能的端到端测试，模拟完整的资产收集和隐私转账流程。

## 测试概述

### 测试流程

1. **数据准备阶段**
   - 创建测试企业和用户钱包
   - 设置自动收集配置
   - 创建企业余额记录（超过转账阈值）

2. **转账执行阶段**  
   - 余额扫描任务：检查余额是否超过阈值
   - 创建转账订单：生成ZKPay转账请求
   - 转账执行任务：执行隐私转账
   - Webhook通知：发送转账完成通知

3. **结果验证阶段**
   - 验证转账订单状态
   - 检查企业余额变化
   - 确认Webhook发送状态

### 测试配置

- **TokenID**: 65535 (0xFFFF) - 测试代币标识
- **链ID**: 714 (BSC主网) - 目标区块链
- **转账阈值**: 10,000 USDT - 触发转账的最小余额
- **测试金额**: 15,000 USDT - 模拟的企业余额

## 文件说明

### `simple-transfer-test.js`
简化的转账测试，直接操作数据库和模拟转账逻辑。

**特点**:
- 🚀 快速执行，无需外部依赖
- 📊 直接数据库操作，便于调试
- 🔄 模拟完整转账流程
- 🧹 自动清理测试数据

### `zkpay-privacy-transfer-test.js`
完整的转账测试，调用SaaS系统API执行转账。

**特点**:
- 🔗 集成SaaS系统API
- ⚙️ 支持定时任务配置
- 🎯 真实的业务流程
- 📡 实际的Webhook通知

### `transfer-test-config.yaml`
测试配置文件，定义数据库连接、测试参数等。

## 使用方法

### 前置条件

1. **数据库准备**
   ```bash
   # 确保PostgreSQL运行在正确端口
   docker ps | grep postgres
   
   # 检查数据库连接
   PGPASSWORD=zkpay psql -h localhost -p 5432 -U zkpay -d zkpay -c "SELECT current_database();"
   ```

2. **SaaS服务运行**（仅完整测试需要）
   ```bash
   cd /Users/qizhongzhu/zk_saas/saas
   npm start
   ```

### 运行简化测试

```bash
cd /Users/qizhongzhu/zk_saas/e2e-tests/5-zkpay-privacy-transfer-e2e

# 运行完整测试
node simple-transfer-test.js
```

### 运行完整测试

```bash
cd /Users/qizhongzhu/zk_saas/e2e-tests/5-zkpay-privacy-transfer-e2e

# 安装依赖
npm install

# 运行完整测试
node zkpay-privacy-transfer-test.js

# 或分步执行
node zkpay-privacy-transfer-test.js setup          # 设置测试数据
node zkpay-privacy-transfer-test.js balance-scan   # 余额扫描
node zkpay-privacy-transfer-test.js transfer-exec  # 转账执行
node zkpay-privacy-transfer-test.js webhook        # Webhook通知
node zkpay-privacy-transfer-test.js cleanup        # 清理数据
```

### 环境变量配置

```bash
# 数据库配置
export DB_HOST=localhost
export DB_PORT=5432
export DB_NAME=zkpay
export DB_USER=zkpay
export DB_PASSWORD=zkpay

# SaaS API配置
export SAAS_API_URL=http://localhost:3000/api/external

# 定时任务配置（用于SaaS系统）
export SCHEDULER_ENABLED=true
export SCHEDULER_MANUAL_MODE=true
export BALANCE_SCAN_INTERVAL=10    # 10秒
export TRANSFER_EXEC_INTERVAL=5    # 5秒
export WEBHOOK_RETRY_INTERVAL=3    # 3秒
```

## 测试输出示例

```
🚀 初始化简化转账测试...
✅ 数据库连接成功
🎯 测试配置:
   - TokenID: 65535 (0xFFFF)
   - 链ID: 714 (BSC主网)
   - 转账阈值: 10000 USDT
   - 测试金额: 15000 USDT

📊 设置测试数据...
✅ 创建测试企业: ZKPay转账测试企业
✅ 创建收集配置
✅ 创建企业余额: 15000 USDT
📊 测试数据设置完成

⚙️  模拟余额扫描任务...
📊 当前余额: 15000 USDT
📊 转账阈值: 10000 USDT
✅ 余额超过阈值，创建转账订单...
✅ 转账订单创建成功:
   - 订单ID: a1b2c3d4-...
   - 金额: 10000 USDT
   - 目标: 0x1234567890123456789012345678901234567890
✅ 余额已锁定

🚀 模拟转账执行任务...
📋 找到 1 个待处理订单

🔄 处理订单: a1b2c3d4...
   - 金额: 10000 USDT
   - 目标: 0x1234567890123456789012345678901234567890
🔐 验证转账授权...
✅ 授权验证通过
💸 执行ZKPay隐私转账...
✅ ZKPay转账成功:
   - Checkbook: ckb_1672531200_abc12345
   - Check: chk_1672531200_def67890
✅ 订单状态已更新
📡 发送Webhook通知...
✅ Webhook发送成功

📊 测试结果汇总:
=====================================
💰 企业余额状态:
   - 总余额: 15000 USDT
   - 可用余额: 5000 USDT
   - 锁定余额: 10000 USDT

📋 转账订单状态:
   - 订单 a1b2c3d4: processing
     金额: 10000 USDT
     目标: 0x1234567890123456789012345678901234567890
     Checkbook: ckb_1672531200_abc12345
     Webhook: sent
=====================================

🎉 隐私转账测试完成！
✅ 测试流程执行成功
✅ 转账金额: 10000 USDT
✅ 目标地址: 0x1234567890123456789012345678901234567890
🧹 清理测试数据...
✅ 测试数据清理完成
```

## 故障排除

### 常见问题

1. **数据库连接失败**
   ```bash
   # 检查PostgreSQL服务状态
   docker ps | grep postgres
   
   # 检查端口占用
   lsof -ti:5432
   ```

2. **SaaS API连接超时**
   ```bash
   # 检查SaaS服务状态
   curl http://localhost:3000/api/external/health
   
   # 查看SaaS服务日志
   cd /Users/qizhongzhu/zk_saas/saas
   tail -f *.log
   ```

3. **测试数据残留**
   ```bash
   # 手动清理测试数据
   node zkpay-privacy-transfer-test.js cleanup
   ```

### 调试技巧

1. **查看数据库状态**
   ```sql
   -- 查看企业余额
   SELECT * FROM enterprise_balances ORDER BY "createdAt" DESC LIMIT 5;
   
   -- 查看转账订单
   SELECT * FROM transfer_orders ORDER BY "createdAt" DESC LIMIT 5;
   
   -- 查看收集配置
   SELECT * FROM auto_collection_configs ORDER BY "createdAt" DESC LIMIT 5;
   ```

2. **监控测试进度**
   ```bash
   # 实时监控数据库变化
   watch -n 2 'PGPASSWORD=zkpay psql -h localhost -p 5432 -U zkpay -d zkpay -c "SELECT COUNT(*) FROM transfer_orders;"'
   ```

## 扩展测试

### 添加新的测试场景

1. **多企业并发转账**
2. **不同代币类型转账**
3. **转账失败重试机制**
4. **Webhook重试机制**
5. **余额不足场景**

### 集成到CI/CD

```yaml
# .github/workflows/zkpay-transfer-test.yml
name: ZKPay Transfer E2E Test

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    
    services:
      postgres:
        image: postgres:15-alpine
        env:
          POSTGRES_USER: zkpay
          POSTGRES_PASSWORD: zkpay
          POSTGRES_DB: zkpay
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
        ports:
          - 5432:5432
    
    steps:
      - uses: actions/checkout@v3
      
      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '18'
          
      - name: Install dependencies
        run: |
          cd e2e-tests/5-zkpay-privacy-transfer-e2e
          npm install
          
      - name: Run transfer test
        env:
          DB_HOST: localhost
          DB_PORT: 5432
          DB_NAME: zkpay
          DB_USER: zkpay
          DB_PASSWORD: zkpay
        run: |
          cd e2e-tests/5-zkpay-privacy-transfer-e2e
          node simple-transfer-test.js
```

