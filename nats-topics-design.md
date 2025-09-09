# NATS 消息主题设计规范

## 🎯 设计原则

### 架构说明
- **共享NATS实例**: 所有服务使用同一个NATS，节省资源
- **主题分离**: 通过不同主题避免消息冲突
- **统一Scanner**: 一个Block Scanner扫描所有链，发布到不同主题
- **按需订阅**: 各服务只订阅自己关心的消息

### 主题命名规范 (基于现有zkpay项目)
```
zkpay.{chain}.{contract}.{event}
```

- **zkpay**: 固定前缀，与现有项目保持一致
- **chain**: 链名称 (bsc, eth, tron, anvil)
- **contract**: 合约名称 (Treasury, ZKPayProxy, UserWallet, EnterpriseCollector)
- **event**: 事件名称 (DepositReceived, WithdrawRequested, etc.)

## 📋 消息主题分配 (基于现有zkpay项目)

### Block Scanner 发布的主题 (唯一的事件发布者)
```
# 实际智能合约事件 (基于合约代码)
zkpay.bsc.GlobalWalletFactory.WalletCreated           # 钱包创建
zkpay.bsc.GlobalWalletFactory.BatchWalletsCreated     # 批量钱包创建
zkpay.bsc.GlobalWalletFactory.WalletFundsReceived     # 钱包资金接收 (集中化事件)
zkpay.bsc.GlobalWalletFactory.WalletFundsCollected    # 钱包资金归集 (集中化事件)
zkpay.bsc.GlobalWalletFactory.WalletFundsWithdrawn    # 钱包资金提现 (集中化事件)

zkpay.bsc.EnterpriseCollector.NativeTokenReceived    # 企业收到原生代币
zkpay.bsc.EnterpriseCollector.FundsCollected         # 企业资金归集
zkpay.bsc.EnterpriseCollector.FundsWithdrawn         # 企业资金提现

zkpay.bsc.UserWallet.NativeTokenReceived             # 用户钱包收到原生代币
zkpay.bsc.UserWallet.TokenTransferred                # 用户钱包代币转账

# ERC20代币事件 (USDT/USDC等)
zkpay.bsc.USDT.Transfer                               # USDT转账事件
zkpay.bsc.USDC.Transfer                               # USDC转账事件
zkpay.bsc.TestUSDT.Transfer                           # 测试USDT转账事件

# zkpay项目现有事件 (如果需要兼容)
zkpay.bsc.Treasury.DepositReceived                    # Treasury充值
zkpay.bsc.ZKPayProxy.WithdrawRequested                # 提现请求
zkpay.bsc.ZKPayProxy.DepositRecorded                  # 存款记录

# 实际主题格式 (来自blockscanner代码)
# subject := fmt.Sprintf("%s.%s.%s.%s", subjectPrefix, chainName, contractName, eventName)
# 默认 subjectPrefix = "zkpay"
```

### 其他服务 (只订阅，不发布)
```
# SaaS API 服务订阅  
zkpay.bsc.GlobalWalletFactory.*                    # 监听钱包创建事件
zkpay.bsc.GlobalWalletFactory.WalletFundsReceived  # 监听用户充值（更新订单状态）
zkpay.bsc.EnterpriseCollector.*                    # 监听企业归集事件
zkpay.bsc.USDT.Transfer                            # 监听USDT转账（用于订单匹配）
zkpay.bsc.USDC.Transfer                            # 监听USDC转账（用于订单匹配）

# Backend 服务订阅
zkpay.bsc.GlobalWalletFactory.WalletFundsReceived  # 监听用户充值
zkpay.bsc.EnterpriseCollector.NativeTokenReceived # 监听企业收款
zkpay.bsc.Treasury.DepositReceived                 # 监听Treasury充值（兼容zkpay）
zkpay.bsc.ZKPayProxy.WithdrawRequested             # 监听提现请求（兼容zkpay）

# ZKVM 服务订阅
zkpay.bsc.ZKPayProxy.WithdrawRequested             # 监听提现请求（生成证明）
```

## 🔄 服务间通信流程 (简化版)

### 充值流程示例
```
1. 用户向UserWallet充值 → UserWallet调用GlobalWalletFactory记录事件
   zkpay.bsc.GlobalWalletFactory.WalletFundsReceived → {enterpriseContract, wallet, token, amount, from}

2. SaaS API 订阅并更新订单状态
   - 订阅: zkpay.bsc.GlobalWalletFactory.WalletFundsReceived
   - 处理: 匹配订单、更新状态、Webhook推送

3. Backend 订阅并处理业务逻辑
   - 订阅: zkpay.bsc.GlobalWalletFactory.WalletFundsReceived
   - 处理: 多签验证、余额更新、风控检查
```

### USDT/USDC转账监听示例
```
1. Scanner 检测到USDT转账 (发布事件)
   zkpay.bsc.USDT.Transfer → {from, to, value, txHash}

2. SaaS API 订阅并匹配订单
   - 订阅: zkpay.bsc.USDT.Transfer
   - 处理: 检查to地址是否为用户钱包，匹配对应订单
```

### 提现流程示例  
```
1. Scanner 检测到提现请求 (发布事件)
   zkpay.bsc.ZKPayProxy.WithdrawRequested → {withdrawId, amount, target}

2. Backend 订阅并处理提现
   - 订阅: zkpay.bsc.ZKPayProxy.WithdrawRequested
   - 处理: 多签验证、资金转移

3. ZKVM 订阅并生成证明 (如需要)
   - 订阅: zkpay.bsc.ZKPayProxy.WithdrawRequested
   - 处理: 生成零知识证明

4. Scanner 检测到提现完成 (发布事件)
   zkpay.bsc.ZKPayProxy.WithdrawCompleted → {withdrawId, txHash}
```

### 企业归集流程示例
```
1. Scanner 检测到企业收款 (发布事件)
   zkpay.bsc.EnterpriseCollector.DepositReceived → {enterprise, amount, user}

2. SaaS API 订阅并更新企业余额
   - 订阅: zkpay.bsc.EnterpriseCollector.*
   - 处理: 企业账户余额更新

3. Scanner 检测到归集完成 (发布事件)  
   zkpay.bsc.EnterpriseCollector.Collected → {enterprise, totalAmount, txHash}
```

## 📊 服务订阅配置 (简化版)

### SaaS API 服务订阅
```javascript
// 订阅钱包资金接收事件（集中化事件，来自GlobalWalletFactory）
nats.subscribe('zkpay.bsc.GlobalWalletFactory.WalletFundsReceived', {queue: 'saas-api-workers'});

// 订阅钱包创建事件
nats.subscribe('zkpay.bsc.GlobalWalletFactory.WalletCreated', {queue: 'saas-api-workers'});
nats.subscribe('zkpay.bsc.GlobalWalletFactory.BatchWalletsCreated', {queue: 'saas-api-workers'});

// 订阅企业归集事件
nats.subscribe('zkpay.bsc.EnterpriseCollector.*', {queue: 'saas-api-workers'});

// 订阅ERC20代币转账（用于订单匹配）
nats.subscribe('zkpay.bsc.USDT.Transfer', {queue: 'saas-api-workers'});
nats.subscribe('zkpay.bsc.USDC.Transfer', {queue: 'saas-api-workers'});
```

### Backend 服务订阅
```javascript
// 订阅钱包资金接收事件（集中化事件）
nats.subscribe('zkpay.bsc.GlobalWalletFactory.WalletFundsReceived', {queue: 'backend-workers'});

// 订阅企业收款事件
nats.subscribe('zkpay.bsc.EnterpriseCollector.NativeTokenReceived', {queue: 'backend-workers'});

// 兼容zkpay项目的事件
nats.subscribe('zkpay.bsc.Treasury.DepositReceived', {queue: 'backend-workers'});
nats.subscribe('zkpay.bsc.ZKPayProxy.WithdrawRequested', {queue: 'backend-workers'});
```

### ZKVM 服务订阅
```javascript
// 订阅提现请求事件（需要生成证明时）
nats.subscribe('zkpay.bsc.ZKPayProxy.WithdrawRequested', {queue: 'zkvm-workers'});
```

## 🔒 权限控制

### 服务权限矩阵 (简化版)
| 服务 | 发布权限 | 订阅权限 |
|------|----------|----------|
| Scanner | zkpay.*.*.* | scanner.request.> |
| SaaS API | 无 | zkpay.bsc.GlobalWalletFactory.*, zkpay.bsc.EnterpriseCollector.*, zkpay.bsc.USDT.Transfer, zkpay.bsc.USDC.Transfer |
| Backend | 无 | zkpay.bsc.GlobalWalletFactory.WalletFundsReceived, zkpay.bsc.EnterpriseCollector.NativeTokenReceived, zkpay.bsc.Treasury.DepositReceived, zkpay.bsc.ZKPayProxy.WithdrawRequested |
| ZKVM | 无 | zkpay.bsc.ZKPayProxy.WithdrawRequested |

### NATS 配置示例 (简化版)
```conf
# nats.conf
authorization {
  users = [
    {
      user: "scanner"
      password: "scanner-secret-2024"
      permissions: {
        publish: ["zkpay.>"]                    # Scanner可以发布所有zkpay事件
        subscribe: ["scanner.request.>"]        # Scanner订阅扫描请求
      }
    }
    {
      user: "saas-api"
      password: "saas-secret-2024"
      permissions: {
        publish: []                             # SaaS API不发布事件
        subscribe: [
          "zkpay.bsc.GlobalWalletFactory.>",       # 钱包相关事件
          "zkpay.bsc.EnterpriseCollector.>",       # 企业归集事件
          "zkpay.bsc.USDT.Transfer",               # USDT转账事件
          "zkpay.bsc.USDC.Transfer"                # USDC转账事件
        ]
      }
    }
    {
      user: "backend"
      password: "backend-secret-2024"
      permissions: {
        publish: []                             # Backend不发布事件
        subscribe: [
          "zkpay.bsc.GlobalWalletFactory.WalletFundsReceived", # 钱包资金接收
          "zkpay.bsc.EnterpriseCollector.NativeTokenReceived", # 企业收款
          "zkpay.bsc.Treasury.DepositReceived",                # Treasury充值（兼容）
          "zkpay.bsc.ZKPayProxy.WithdrawRequested"             # 提现请求（兼容）
        ]
      }
    }
    {
      user: "zkvm"
      password: "zkvm-secret-2024"
      permissions: {
        publish: []                             # ZKVM不发布事件
        subscribe: ["zkpay.bsc.ZKPayProxy.WithdrawRequested"]
      }
    }
  ]
}
```

## ✅ **总结 (简化版)**

通过这种设计，我们实现了：

1. **📡 单一事件源**: 只有Block Scanner发布事件，其他服务只订阅
2. **🔄 共享基础设施**: 一个NATS实例，一个Block Scanner，节省资源
3. **🎯 按需订阅**: 各服务只订阅自己关心的智能合约事件
4. **🔒 简化权限**: Scanner有发布权限，其他服务只有订阅权限
5. **📊 负载均衡**: 使用Queue Groups实现服务实例间的负载均衡

**核心原则**: Block Scanner是唯一的事件发布者，所有其他服务都是事件消费者。这样避免了复杂的服务间消息交互，保持架构简单清晰。
