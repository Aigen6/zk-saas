# SaaS系统区块链监听配置指南

## 🎯 监听目标

SaaS系统需要监听以下区块链事件：
1. **USDT/USDC Transfer事件** - 用户充值检测
2. **企业合约事件** - 归集和提现操作
3. **用户钱包事件** - 资金流动监控

## 🏗️ 架构设计

```
┌─────────────────┐    NATS     ┌──────────────────┐    Webhook    ┌─────────────────┐
│   Blockscanner  │─────────────▶│  SaaS Backend   │─────────────▶│  Enterprise     │
│   (独立服务)     │              │  Event Handler  │              │  Webhook URL    │
└─────────────────┘              └──────────────────┘              └─────────────────┘
        │                                 │                                
        │ Token Transfer                  │ Process Events                 
        │ Collection Events               │ Update Database                
        │ Withdrawal Events               │ Send Notifications             
        └─────────────────────────────────┘                                
```

## 📋 Blockscanner配置文件

### 基础配置 (`saas-blockscanner-config.yaml`)

```yaml
server:
  host: 0.0.0.0
  port: 18081  # 避免与ZKPay scanner端口冲突
  readTimeout: 30
  writeTimeout: 30
  idleTimeout: 120
  enableCORS: true
  enableRequestLog: true

database:
  type: postgres
  dsn: postgres://zkpay:zkpay@localhost:5432/zkpay_saas?sslmode=disable
  maxOpenConns: 25
  maxIdleConns: 5
  connMaxLifetime: 60
  enableLog: true
  autoMigrate: true

# NATS消息队列配置 - 与SaaS Backend通信
nats:
  host: localhost
  port: 4222
  url: "nats://localhost:4222"
  enableJetStream: false
  name: saas-blockscanner
  connectTimeout: 10
  reconnectWait: 2
  maxReconnects: 60
  publish:
    subjectPrefix: saas
    enabled: true
    timeout: 5
    maxPending: 1000
    async: true
  # SaaS事件通知配置
  saas_events:
    enabled: true
    subjects:
      deposit_detected: "saas.events.deposit_detected"
      collection_executed: "saas.events.collection_executed"
      withdrawal_processed: "saas.events.withdrawal_processed"
      user_wallet_activity: "saas.events.user_wallet_activity"

scanner:
  confirmationBlocks: 12
  retryDelay: 5
  batchScan:
    enabled: true
    batchSize: 50    # 减少批次大小，提高响应速度
    blockBatchSize: 20
    maxBlocks: 50
    interval: 1      # 1秒扫描间隔，更快检测充值
    maxConcurrency: 5
    retryLimit: 3
    retryDelay: 5
    enableParallel: true

  chains:
    # BSC测试网配置
    - name: bsc_testnet
      chainId: 714    # SLIP-44标准ID (数据库存储)
      evmChainId: 97  # EVM Chain ID (RPC连接)
      endpoints:
        - "https://data-seed-prebsc-1-s1.binance.org:8545/"
        - "https://data-seed-prebsc-2-s1.binance.org:8545/"
        - "https://data-seed-prebsc-1-s2.binance.org:8545/"
      
      # 企业合约监听配置
      enterprise_contracts:
        # 动态配置：从数据库读取所有已部署的企业合约
        # 示例企业合约
        - name: "EnterpriseCollector_Test"
          address: "0x9579F641083c976B4628516d786D81082374353c"
          type: "enterprise_collector"
          enabled: true
          events:
            - "CollectionExecuted"      # 归集执行事件
            - "WithdrawalProcessed"     # 提现处理事件
            - "FundsReceived"          # 资金接收事件
          notify_saas: true
      
      # 代币合约监听配置
      token_contracts:
        # USDT (BSC测试网)
        - name: "USDT_BSC_Testnet"
          address: "0x337610d27c682E347C9cD60BD4b3b107C9d34dDd"  # BSC测试网USDT
          type: "erc20"
          symbol: "USDT"
          decimals: 18
          enabled: true
          events:
            - "Transfer"
          # 只监听转账到SaaS管理的地址
          filter_to_addresses: "from_database"  # 从数据库读取用户钱包地址
          notify_saas: true
        
        # USDC (BSC测试网)
        - name: "USDC_BSC_Testnet"
          address: "0x64544969ed7EBf5f083679233325356EbE738930"  # BSC测试网USDC
          type: "erc20"
          symbol: "USDC"
          decimals: 18
          enabled: true
          events:
            - "Transfer"
          filter_to_addresses: "from_database"
          notify_saas: true
        
        # BNB (原生代币)
        - name: "BNB_Native"
          address: "0x0000000000000000000000000000000000000000"  # 原生代币标识
          type: "native"
          symbol: "BNB"
          decimals: 18
          enabled: true
          events:
            - "Transfer"  # 监听原生代币转账
          filter_to_addresses: "from_database"
          notify_saas: true

      # 用户钱包监听配置
      user_wallets:
        # 动态配置：从数据库读取所有生成的用户钱包地址
        enabled: true
        events:
          - "Received"              # 接收资金
          - "TokensCollected"       # 代币归集
          - "WithdrawalExecuted"    # 提现执行
        notify_saas: true

logging:
  level: info
  format: json
  enableFileLog: true
  logFile: "logs/saas-scanner.log"
  maxSize: 100
  maxBackups: 10
  maxAge: 7
  compress: true
```

## 🔧 NATS事件格式

### 1. 充值检测事件 (`saas.events.deposit_detected`)

```json
{
  "eventType": "deposit_detected",
  "timestamp": "2025-01-22T10:30:00Z",
  "chainId": "97",
  "txHash": "0xabc123...",
  "blockNumber": 12345678,
  "deposit": {
    "uid": "user123",
    "userWalletAddress": "0x1234...",
    "tokenAddress": "0x337610d27c682E347C9cD60BD4b3b107C9d34dDd",
    "tokenSymbol": "USDT",
    "amount": "1000000000000000000",  # 1 USDT (18 decimals)
    "amountFormatted": "1.0",
    "fromAddress": "0x5678...",
    "enterpriseId": "uuid-here"
  }
}
```

### 2. 归集执行事件 (`saas.events.collection_executed`)

```json
{
  "eventType": "collection_executed",
  "timestamp": "2025-01-22T10:35:00Z",
  "chainId": "97",
  "txHash": "0xdef456...",
  "blockNumber": 12345680,
  "collection": {
    "enterpriseId": "uuid-here",
    "collectorContract": "0x9579F641083c976B4628516d786D81082374353c",
    "userWallets": ["0x1234...", "0x5678..."],
    "tokenAddress": "0x337610d27c682E347C9cD60BD4b3b107C9d34dDd",
    "tokenSymbol": "USDT",
    "totalAmount": "5000000000000000000",  # 5 USDT
    "totalAmountFormatted": "5.0",
    "targetAddress": "0x742d35Cc6565C42c2b50f2F3B96F67a92D4dE0D7"
  }
}
```

### 3. 提现处理事件 (`saas.events.withdrawal_processed`)

```json
{
  "eventType": "withdrawal_processed",
  "timestamp": "2025-01-22T10:40:00Z",
  "chainId": "97",
  "txHash": "0x789abc...",
  "blockNumber": 12345685,
  "withdrawal": {
    "withdrawalId": "uuid-here",
    "enterpriseId": "uuid-here",
    "uid": "user123",
    "targetAddress": "0x742d35Cc6565C42c2b50f2F3B96F67a92D4dE0D7",
    "tokenAddress": "0x337610d27c682E347C9cD60BD4b3b107C9d34dDd",
    "tokenSymbol": "USDT",
    "amount": "2000000000000000000",  # 2 USDT
    "amountFormatted": "2.0",
    "status": "completed"
  }
}
```

## 📡 SaaS Backend集成

### 1. NATS监听器服务 (`src/services/blockchain-monitor.ts`)

```typescript
import { connect, NatsConnection } from 'nats';

export class BlockchainMonitorService {
  private nats: NatsConnection | null = null;
  
  async initialize() {
    this.nats = await connect({ 
      servers: ['nats://localhost:4222'] 
    });
    
    // 监听充值事件
    this.nats.subscribe('saas.events.deposit_detected', {
      callback: (err, msg) => {
        if (err) return;
        const event = JSON.parse(msg.data.toString());
        this.handleDepositDetected(event);
      }
    });
    
    // 监听归集事件
    this.nats.subscribe('saas.events.collection_executed', {
      callback: (err, msg) => {
        if (err) return;
        const event = JSON.parse(msg.data.toString());
        this.handleCollectionExecuted(event);
      }
    });
    
    // 监听提现事件
    this.nats.subscribe('saas.events.withdrawal_processed', {
      callback: (err, msg) => {
        if (err) return;
        const event = JSON.parse(msg.data.toString());
        this.handleWithdrawalProcessed(event);
      }
    });
  }
  
  private async handleDepositDetected(event: any) {
    // 1. 更新数据库中的充值记录状态
    // 2. 发送Webhook通知给企业
    // 3. 触发自动归集策略（如果配置）
  }
  
  private async handleCollectionExecuted(event: any) {
    // 1. 更新归集记录状态
    // 2. 发送Webhook通知
  }
  
  private async handleWithdrawalProcessed(event: any) {
    // 1. 更新提现记录状态
    // 2. 发送Webhook通知
  }
}
```

### 2. 数据库查询接口

Blockscanner需要从SaaS数据库获取监听地址：

```sql
-- 获取所有需要监听的用户钱包地址
SELECT 
  uw.wallet_address,
  uw.uid,
  e.id as enterprise_id,
  uw.chain_id
FROM user_wallets uw
JOIN enterprises e ON uw.enterprise_id = e.id
WHERE e.status = 'active'
  AND uw.chain_id = '97';

-- 获取所有企业合约地址
SELECT 
  ec.collector_contract,
  e.id as enterprise_id,
  e.name,
  ec.chain_id
FROM enterprise_contracts ec
JOIN enterprises e ON ec.enterprise_id = e.id
WHERE e.status = 'active'
  AND ec.collector_contract IS NOT NULL
  AND ec.chain_id = '97';
```

## 🚀 部署和启动

### 1. 环境准备

```bash
# 在ZKPay blockscanner目录
cd /Users/qizhongzhu/zkpay/blockscanner

# 复制SaaS专用配置
cp config.yaml saas-config.yaml
```

### 2. 修改配置文件

将上述YAML配置保存为 `saas-config.yaml`，并修改以下关键配置：
- 数据库DSN指向SaaS数据库
- NATS主题前缀改为 `saas`
- 合约地址使用SaaS部署的地址
- 添加USDT/USDC代币合约监听

### 3. 启动服务

```bash
# 使用SaaS专用配置启动
./blockscanner -config=saas-config.yaml

# 或使用Docker
docker run -d \
  --name saas-blockscanner \
  -v $(pwd)/saas-config.yaml:/app/config.yaml \
  -p 18081:18081 \
  zkpay-blockscanner:latest
```

## 🔗 与SaaS Backend集成

### 1. 添加NATS依赖

```bash
cd /Users/qizhongzhu/zk_saas/saas
pnpm add nats
```

### 2. 创建监听器服务

在 `src/services/` 目录创建 `blockchain-monitor.ts`

### 3. 在应用启动时初始化

```typescript
// src/app.ts
import { BlockchainMonitorService } from './services/blockchain-monitor';

const blockchainMonitor = new BlockchainMonitorService();
await blockchainMonitor.initialize();
```

## 📊 监听的具体事件

### USDT合约事件
```solidity
event Transfer(
    address indexed from,
    address indexed to,
    uint256 value
);
```

### USDC合约事件  
```solidity
event Transfer(
    address indexed from,
    address indexed to,
    uint256 value
);
```

### 企业合约事件
```solidity
// EnterpriseCollector.sol
event CollectionExecuted(
    address indexed collector,
    address[] wallets,
    address indexed token,
    uint256 totalAmount,
    address indexed targetAddress
);

event WithdrawalProcessed(
    address indexed user,
    address indexed token,
    uint256 amount,
    address indexed targetAddress
);
```

### 用户钱包事件
```solidity
// UserWallet.sol
event TokensCollected(
    address indexed token,
    uint256 amount,
    address indexed collector
);

event WithdrawalExecuted(
    address indexed token,
    uint256 amount,
    address indexed targetAddress
);
```

## 🎯 数据流转

1. **Blockscanner** → 扫描区块，检测事件
2. **NATS** → 发布事件到消息队列
3. **SaaS Backend** → 接收事件，处理业务逻辑
4. **Database** → 更新充值/提现/归集记录状态
5. **Webhook** → 通知企业用户

## 🔧 配置管理

### 动态地址配置

Blockscanner需要定期从SaaS数据库同步监听地址：

```yaml
# 在配置中添加数据库同步
address_sync:
  enabled: true
  interval: 300  # 5分钟同步一次
  database:
    dsn: "postgres://zkpay:zkpay@localhost:5432/zkpay_saas?sslmode=disable"
  queries:
    user_wallets: "SELECT wallet_address, uid, enterprise_id FROM user_wallets WHERE chain_id = $1"
    enterprise_contracts: "SELECT collector_contract, enterprise_id FROM enterprise_contracts WHERE chain_id = $1"
```

## 🚨 注意事项

1. **端口分离**: SaaS scanner使用18081，避免与ZKPay scanner (18080)冲突
2. **数据库分离**: 使用SaaS专用数据库 `zkpay_saas`
3. **NATS主题**: 使用 `saas.` 前缀区分事件类型
4. **Chain ID**: 测试网使用97，主网切换到714
5. **地址过滤**: 只监听SaaS管理的地址，避免无关事件
6. **确认块数**: 12个确认块确保事件的最终性

这样配置后，SaaS系统就能实时监听区块链事件，及时处理用户充值、归集和提现操作。

