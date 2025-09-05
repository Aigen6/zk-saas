# TRON 收集器系统

一个完整的 TRON 用户钱包创建、支付监听和批量资金收集系统。

## 🌟 功能特性

### 核心功能

- ✅ **用户钱包创建**: 使用代理模式降低部署成本，每个钱包仅需 2-3 万能量
- ✅ **支付监听**: 实时监听 USDT 转账和余额变化
- ✅ **批量收集**: 智能批量收集用户资金并存入 Treasury
- ✅ **多平台能量租用**: 支持多个能量租用平台，提高可靠性
- ✅ **事件驱动**: 完整的事件系统，便于集成和监控

### 技术优势

- 🔒 **安全可靠**: 多级权限控制和紧急停止机制
- ⚡ **高性能**: 批量操作和智能阈值控制
- 🔄 **自动化**: 定期自动收集和余额监控
- 📊 **可观测**: 详细的统计信息和日志记录
- 🌐 **多网络**: 支持主网、Shasta、Nile 测试网

## 📁 项目结构

```
tron_collector/
├── contracts/                     # 智能合约
│   ├── TronUserWallet.sol         # 用户钱包合约
│   ├── TronUserWalletFactory.sol  # 钱包工厂合约
│   └── OptimizedFundsCollector.sol # 资金收集合约
├── lib/                           # 核心库
│   └── TronCollectorManager.js    # 收集器管理类（专注能量租用）
├── scripts/                       # 脚本工具
│   ├── deploy.js                  # 部署脚本
│   └── test-collection.js         # 测试脚本
├── config/                        # 配置文件
│   ├── config.example.js          # 配置示例
│   └── deployment-*.json          # 部署记录
└── README.md                      # 本文档
```

## 🚀 快速开始

### 1. 安装依赖

```bash
npm install tronweb
```

### 2. 配置环境

复制配置文件并修改：

```bash
cp config/config.example.js config/config.js
```

设置环境变量：

```bash
export TRON_NETWORK=shasta
export TRON_PRIVATE_KEY=your_private_key
export TRON_DEPLOYER_PRIVATE_KEY=your_deployer_private_key
```

### 3. 部署合约

```bash
node scripts/deploy.js
```

### 4. 运行测试

```bash
# 基础功能测试
node scripts/test-collection.js

# 改进功能测试
node scripts/test-improvements.js
```

## 💰 成本分析

### Gas 费对比

| 操作         | 传统方案    | 优化方案   | 节省  |
| ------------ | ----------- | ---------- | ----- |
| 创建用户钱包 | 20 万能量   | 2.5 万能量 | 87.5% |
| 10 用户收集  | 61.6 万能量 | 18 万能量  | 70%   |
| 50 用户收集  | 300 万能量  | 60 万能量  | 80%   |

### 实际成本（以当前 TRON 能量价格计算）

- **单个钱包创建**: ~0.5 TRX
- **10 用户批量收集**: ~3.6 TRX
- **50 用户批量收集**: ~12 TRX

## 📖 使用指南

### 基本使用

```javascript
const { TronCollectorManager } = require("./lib/TronCollectorManager");

// 初始化管理器
const manager = new TronCollectorManager(config);
await manager.initialize();

// 创建用户钱包
const result = await manager.createUserWallet("user123");
console.log("钱包地址:", result.walletAddress);

// 开始监听支付
await manager.startPaymentMonitoring();

// 执行智能收集
const collectionResult = await manager.executeSmartCollection();
console.log("收集结果:", collectionResult);
```

### 事件监听

```javascript
// 监听钱包创建
manager.on("walletCreated", (data) => {
  console.log(`用户 ${data.userId} 的钱包已创建: ${data.walletAddress}`);
});

// 监听支付接收
manager.on("paymentReceived", (data) => {
  console.log(`用户 ${data.userId} 收到 ${data.amount / 1000000} USDT`);
});

// 监听收集完成
manager.on("collectionCompleted", (data) => {
  console.log(`收集完成，交易哈希: ${data.txHash}`);
});
```

### 批量操作

```javascript
// 批量创建钱包
const userIds = ["user1", "user2", "user3"];
const batchResult = await manager.batchCreateWallets(userIds);

// 手动批量收集
const collectionResult = await manager.executeManualCollection(
  userIds,
  "MANUAL"
);

// 启动自动收集
await manager.startAutoCollection(3600000); // 每小时收集一次
```

## 🔧 配置说明

### 核心配置

```javascript
{
    // 网络配置
    network: 'shasta', // 'mainnet' | 'shasta' | 'nile'

    // 合约地址
    contracts: {
        factory: 'TFactory_Address',
        collector: 'TCollector_Address',
        treasury: 'TTreasury_Address'
    },

    // 收集参数
    collector: {
        collectionThreshold: 10000000, // 10 USDT
        minCollectionAmount: 1000000,  // 1 USDT
        batchSizeLimit: 50,
        autoCollectionInterval: 3600000 // 1小时
    }
}
```

### 监听配置

```javascript
{
    monitor: {
        balanceCheckInterval: 30000,   // 30秒检查余额
        autoStartMonitoring: true,     // 自动开始监听
        autoStartCollection: false     // 手动控制收集
    }
}
```

## 🔐 安全机制

### 权限控制

1. **多级权限**: Owner、Manager、Collector 不同权限级别
2. **授权列表**: 只有授权地址可以执行收集操作
3. **紧急停止**: 支持紧急暂停所有操作

### 安全检查

```javascript
// 检查合约权限
const stats = await manager.getStats();
console.log("授权收集员:", stats.collector.authorizedCollectors);

// 紧急停止（仅Owner）
await collectorContract.pause().send();
```

## 📊 监控统计

### 获取统计信息

```javascript
const stats = await manager.getStats();

console.log("收集器统计:");
console.log("- 总收集金额:", stats.collector.totalCollected / 1000000, "USDT");
console.log("- 总收集次数:", stats.collector.totalCollections);
console.log("- 当前余额:", stats.collector.currentBalance / 1000000, "USDT");

console.log("工厂统计:");
console.log("- 总钱包数:", stats.factory.totalWallets);

console.log("管理器统计:");
console.log("- 缓存钱包数:", stats.manager.cachedWallets);
console.log("- 监听状态:", stats.manager.isMonitoring);
```

### 余额监控

```javascript
// 检查所有用户余额
const balances = await manager.checkAllUserBalances();
for (const balance of balances) {
  console.log(`${balance.userId}: ${balance.balanceUSDT} USDT`);
}

// 检查单个用户余额
const userBalance = await manager.getUserBalance("user123");
console.log(`余额: ${userBalance / 1000000} USDT`);
```

## 🧪 测试

### 运行完整测试套件

```bash
node scripts/test-collection.js
```

测试包括：

- ✅ 钱包创建测试
- ✅ 余额检查测试
- ✅ 支付监听测试
- ✅ 智能收集测试
- ✅ 手动收集测试
- ✅ 统计信息测试

### 测试网络

推荐使用 Shasta 测试网进行开发测试：

```bash
# 获取测试TRX
# 访问: https://www.trongrid.io/shasta

# 获取测试USDT
# 合约地址: TG3XXyExBkPp9nzdajDZsozEu4BkaSJozs
```

## 🔧 部署指南

### 1. 准备环境

- 确保有足够的 TRX 余额（建议 100+ TRX）
- 配置好私钥和网络设置

### 2. 部署合约

```bash
# 设置环境变量
export TRON_NETWORK=shasta
export TRON_DEPLOYER_PRIVATE_KEY=your_key

# 执行部署
node scripts/deploy.js
```

### 3. 验证部署

```bash
# 检查部署结果
cat config/deployment-shasta.json

# 验证合约功能
node scripts/test-collection.js
```

### 4. 配置 Treasury（可选）

如果要集成 Treasury 合约：

```bash
export TREASURY_ADDRESS=your_treasury_address
node scripts/deploy.js
```

## 🎯 最佳实践

### 1. Gas 费优化

- 使用智能收集而非单个收集
- 设置合理的收集阈值（10 USDT+）
- 利用能量租赁服务降低成本

### 2. 安全考虑

- 定期轮换私钥
- 监控授权列表变化
- 设置合理的批量限制

### 3. 性能优化

- 合理设置监听间隔
- 使用事件驱动而非轮询
- 实施适当的缓存策略

### 4. 错误处理

```javascript
try {
  await manager.executeSmartCollection();
} catch (error) {
  if (error.message.includes("insufficient balance")) {
    // 余额不足，等待下次收集
    console.log("余额不足，延后收集");
  } else {
    // 其他错误，记录并告警
    console.error("收集失败:", error.message);
  }
}
```

## 🤝 贡献指南

欢迎提交 Issue 和 Pull Request！

### 开发流程

1. Fork 项目
2. 创建功能分支
3. 提交更改
4. 运行测试
5. 创建 Pull Request

### 代码规范

- 使用 ESLint 进行代码检查
- 遵循 JSDoc 注释规范
- 保持单元测试覆盖率

## 📄 许可证

MIT License

## 🙋‍♂️ 支持

如有问题，请提交 Issue 或联系开发团队。

---

**注意**: 本系统适用于生产环境，但请在充分测试后再部署到主网。
