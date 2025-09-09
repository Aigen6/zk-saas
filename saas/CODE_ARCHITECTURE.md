# ZK_SAAS 代码架构文档

## 📋 项目概述

ZK_SAAS 是一个基于 ZKPay 隐私转账技术的企业级 SaaS 服务，为企业提供隐私收付款解决方案。

## 🏗️ 整体架构

### 架构层次图

```
┌─────────────────────────────────────────────────────────────┐
│                    应用入口层                                 │
├─────────────────────────────────────────────────────────────┤
│  server.ts (HTTP API服务)  │  transfer-scheduler-service.ts  │
│                            │     (独立定时任务服务)           │
└─────────────────────────────────────────────────────────────┘
                              │
┌─────────────────────────────────────────────────────────────┐
│                     路由层                                   │
├─────────────────────────────────────────────────────────────┤
│                  routes/index.ts                            │
│              (统一路由配置与分发)                             │
└─────────────────────────────────────────────────────────────┘
                              │
┌─────────────────────────────────────────────────────────────┐
│                   中间件层                                   │
├─────────────────────────────────────────────────────────────┤
│  auth.ts     │  admin-auth.ts  │     validation.ts           │
│  (API认证)   │  (管理员认证)    │     (参数验证)               │
└─────────────────────────────────────────────────────────────┘
                              │
┌─────────────────────────────────────────────────────────────┐
│                   控制器层                                   │
├─────────────────────────────────────────────────────────────┤
│ business.ts  │ management.ts │ query.ts │ enterprise.ts      │
│ admin.ts     │ admin-contracts.ts │ scheduler.ts             │
└─────────────────────────────────────────────────────────────┘
                              │
┌─────────────────────────────────────────────────────────────┐
│                    服务层                                    │
├─────────────────────────────────────────────────────────────┤
│ transfer-scheduler.ts (核心转账调度)                         │
│ wallet-generation.ts │ blockchain-monitor.ts                │
│ webhook-service.ts   │ enterprise-deployment.ts             │
│ factory-deployment.ts│ signature-verification.ts            │
│ audit-logger.ts                                             │
└─────────────────────────────────────────────────────────────┘
                              │
┌─────────────────────────────────────────────────────────────┐
│                   数据层                                     │
├─────────────────────────────────────────────────────────────┤
│ models/index.ts    │ models/stats-views.ts                  │
│ models/contracts.ts│ database/                              │
└─────────────────────────────────────────────────────────────┘
                              │
┌─────────────────────────────────────────────────────────────┐
│                   工具层                                     │
├─────────────────────────────────────────────────────────────┤
│ logger.ts │ crypto.ts │ chain-helpers.ts │ amount-formatter.ts│
│ token-utils.ts │ data-transform.ts │ chain-config.ts        │
└─────────────────────────────────────────────────────────────┘
```

## 📁 目录结构详解

### 🚀 应用入口层

#### `server.ts` - 主HTTP服务器
- **职责**: Express应用初始化、中间件配置、路由注册
- **功能**: 
  - CORS配置
  - 安全中间件(helmet)
  - 限流配置
  - Swagger文档
  - 健康检查
- **端口**: 3000
- **启动**: `npm start`

#### `transfer-scheduler-service.ts` - 定时任务服务
- **职责**: 独立运行的转账调度服务
- **功能**:
  - 余额扫描任务
  - 转账执行任务
  - Webhook重试任务
- **启动**: `node dist/transfer-scheduler-service.js`

### 📋 路由层

#### `routes/index.ts` - 统一路由配置
- **职责**: URL路径与控制器方法的映射
- **分类**:
  - 配置类接口 (`/management/*`)
  - 业务类接口 (`/deposit/*`, `/withdrawal/*`, `/order/*`)
  - 查询类接口 (`/management/*-records`)
  - 企业管理接口 (`/enterprise/*`)
  - 管理员接口 (`/admin/*`)

#### `routes/scheduler.ts` - 调度器专用路由
- **职责**: 定时任务手动控制接口
- **功能**: 手动触发余额扫描、转账执行

### 🛡️ 中间件层

#### `middleware/auth.ts` - API认证中间件
- **功能**:
  - `apiKeyAuth`: API Key认证
  - `fullAuth`: 完整认证(API Key + 签名)
  - `checkEnterpriseStatus`: 企业状态检查
  - `checkWebhookConfig`: Webhook配置检查

#### `middleware/admin-auth.ts` - 管理员认证
- **功能**:
  - JWT Token认证
  - 角色权限检查
  - 会话管理

#### `middleware/validation.ts` - 参数验证
- **功能**: 基于Joi的请求参数验证

### 🎮 控制器层

#### `controllers/business.ts` - 核心业务控制器
- **职责**: 处理企业核心业务需求
- **接口**:
  - 生成充值地址
  - 创建提现申请
  - 创建支付订单
  - 执行安全转账

#### `controllers/management.ts` - 配置管理控制器
- **职责**: 企业配置管理
- **接口**:
  - 公钥管理
  - Webhook配置
  - 自动归集策略配置

#### `controllers/query.ts` - 查询控制器
- **职责**: 数据查询接口
- **接口**:
  - 订单状态查询
  - 交易记录查询
  - 地址池查询

#### `controllers/enterprise.ts` - 企业管理控制器
- **职责**: 企业注册与管理
- **接口**:
  - 企业注册申请
  - 企业信息更新
  - API凭证管理

#### `controllers/admin.ts` - 管理员控制器
- **职责**: 系统管理功能
- **接口**:
  - 地址签名管理
  - 审计日志查询

#### `controllers/admin-contracts.ts` - 合约部署控制器
- **职责**: 智能合约部署管理
- **接口**:
  - Factory合约部署
  - Enterprise合约部署
  - 合约状态查询

#### `controllers/scheduler.ts` - 调度器控制器
- **职责**: 定时任务手动控制
- **接口**:
  - 手动触发任务
  - 任务状态查询

### 🔧 服务层

#### `services/transfer-scheduler.ts` - 核心转账调度服务 ⭐
- **职责**: 统一的转账处理服务
- **功能**:
  - 余额扫描与订单创建
  - ZKPay隐私转账执行
  - 安全转账处理
  - 批量转账处理
- **关键方法**:
  - `executeBalanceScanTask()`: 扫描企业余额
  - `executeTransferTask()`: 执行转账订单
  - `executeZKPayTransfer()`: ZKPay转账实现
  - `executeSecureWithdrawal()`: 安全提现
  - `executeBatchSecureTransfer()`: 批量转账

#### `services/wallet-generation.ts` - 钱包生成服务
- **职责**: 生成企业充值地址
- **功能**: HD钱包地址派生

#### `services/blockchain-monitor.ts` - 区块链监控服务
- **职责**: 监控区块链事件
- **功能**: 充值事件监听

#### `services/enterprise-deployment.ts` - 企业合约部署
- **职责**: 部署企业专属合约
- **功能**: EnterpriseCollector合约部署

#### `services/factory-deployment.ts` - 工厂合约部署
- **职责**: 部署Factory合约
- **功能**: 合约工厂管理

#### `services/webhook-service.ts` - Webhook通知服务
- **职责**: 向企业发送状态通知
- **功能**: HTTP回调通知

#### `services/signature-verification.ts` - 签名验证服务
- **职责**: 验证企业签名
- **功能**: ECDSA签名验证

#### `services/audit-logger.ts` - 审计日志服务
- **职责**: 记录系统操作日志
- **功能**: 操作审计与追踪

### 🗄️ 数据层

#### `models/index.ts` - 数据模型定义
- **包含模型**:
  - `Enterprise`: 企业信息
  - `UserWallet`: 用户钱包
  - `DepositRecord`: 充值记录
  - `WithdrawalRecord`: 提现记录
  - `PaymentOrder`: 支付订单
  - `TransferOrder`: 转账订单
  - `EnterpriseBalance`: 企业余额
  - `AutoCollectionConfig`: 自动归集配置

#### `models/stats-views.ts` - 统计视图
- **职责**: SQL视图定义
- **功能**: 复杂统计查询优化

#### `models/contracts.ts` - 合约模型
- **职责**: 智能合约状态管理
- **功能**: 合约地址与状态追踪

### 🛠️ 工具层

#### `utils/amount-formatter.ts` - 金额格式化工具 ⭐
- **职责**: 统一金额处理逻辑
- **功能**:
  - 18位精度转换
  - 显示格式化
  - SDK格式转换

#### `utils/logger.ts` - 日志工具
- **职责**: 统一日志记录
- **功能**: 分级日志、文件输出

#### `utils/crypto.ts` - 加密工具
- **职责**: 加密解密操作
- **功能**: ECDSA、AES加密

#### `utils/chain-helpers.ts` - 区块链工具
- **职责**: 区块链操作辅助
- **功能**: 交易构建、地址验证

#### `utils/chain-config.ts` - 链配置
- **职责**: 多链配置管理
- **功能**: RPC端点、合约地址

#### `utils/token-utils.ts` - 代币工具
- **职责**: 代币信息处理
- **功能**: 精度转换、符号映射

#### `utils/data-transform.ts` - 数据转换
- **职责**: 数据格式转换
- **功能**: API响应格式化

### ⚙️ 配置层

#### `config/index.ts` - 系统配置
- **配置项**:
  - 数据库连接
  - Redis配置
  - 区块链RPC
  - 调度器配置
  - 代币配置

## 🔄 核心业务流程

### 1. 充值地址生成流程
```
用户请求 → business.ts → wallet-generation.ts → 数据库存储 → 返回地址
```

### 2. 自动转账执行流程
```
定时扫描 → transfer-scheduler.ts → 创建订单 → ZKPay转账 → 更新状态 → Webhook通知
```

### 3. 企业配置管理流程
```
管理请求 → management.ts → 参数验证 → 数据库更新 → 审计日志 → 返回结果
```

### 4. 安全提现流程
```
提现请求 → business.ts → 签名验证 → transfer-scheduler.ts → ZKPay转账 → 状态更新
```

## 🎯 关键设计原则

### 1. 单一职责原则
- 每个服务只负责特定功能领域
- 控制器只处理HTTP请求响应
- 服务层包含核心业务逻辑

### 2. 代码复用原则
- 统一的金额格式化(`amount-formatter.ts`)
- 统一的转账处理(`transfer-scheduler.ts`)
- 统一的工具函数库

### 3. 模块化设计
- 按功能职责分层
- 清晰的依赖关系
- 便于单元测试

### 4. 安全性设计
- 多层认证机制
- 签名验证
- 操作审计

## 🔧 最近优化记录

### 功能合并优化
- ✅ 合并 `secure-transfer.ts` 到 `transfer-scheduler.ts`
- ✅ 统一转账处理逻辑
- ✅ 消除重复代码

### 金额处理优化
- ✅ 创建 `amount-formatter.ts` 统一金额处理
- ✅ 18位精度标准化
- ✅ SDK格式转换标准化

### 测试支持优化
- ✅ 添加测试模式配置
- ✅ 支持跳过签名验证
- ✅ 环境变量控制

## 📊 性能特点

### 异步处理
- HTTP API与定时任务分离
- 非阻塞的转账处理
- 队列化的Webhook通知

### 数据库优化
- 统计视图预计算
- 索引优化
- 连接池管理

### 缓存策略
- Redis缓存配置
- 内存缓存热点数据
- 查询结果缓存

## 🚀 部署架构

### 服务组件
1. **HTTP API服务** - 处理业务请求
2. **定时任务服务** - 执行后台任务
3. **数据库** - PostgreSQL
4. **缓存** - Redis
5. **区块链节点** - RPC连接

### 扩展性设计
- 水平扩展支持
- 负载均衡
- 服务发现

## 📝 开发规范

### 代码规范
- TypeScript严格模式
- ESLint代码检查
- Prettier格式化

### 测试规范
- 单元测试覆盖
- 集成测试
- E2E测试

### 文档规范
- API文档(Swagger)
- 代码注释
- 架构文档

---

**文档版本**: v1.0  
**更新时间**: 2025-01-21  
**维护者**: ZKPay Team



