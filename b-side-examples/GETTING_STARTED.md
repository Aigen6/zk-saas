# ZK SaaS B端用户集成快速入门指南

欢迎使用ZK SaaS B端用户集成示例！本指南将帮助您快速上手，从环境配置到运行第一个示例。

## 📋 前置要求

### 系统要求
- **Node.js**: >= 16.0.0
- **npm**: >= 8.0.0
- **操作系统**: macOS, Linux, Windows (WSL)

### 账户要求
- ZK SaaS平台企业账户
- 企业API密钥和密钥对
- 测试网络的测试代币（用于测试）

## 🚀 快速开始

### 方法1: 使用快速启动脚本（推荐）

```bash
# 进入示例目录
cd /Users/qizhongzhu/zk_saas/b-side-examples

# 运行快速启动脚本
./quick-start.sh
```

脚本将自动完成：
- ✅ 系统要求检查
- ✅ 依赖安装
- ✅ 环境配置
- ✅ RSA密钥生成
- ✅ 配置验证
- ✅ 健康检查

### 方法2: 手动设置

```bash
# 1. 安装依赖
npm install

# 2. 复制环境配置
cp config/example.env .env

# 3. 创建必要目录
mkdir -p logs test-reports

# 4. 生成RSA密钥对
npm run setup:keys

# 5. 验证配置
npm run health
```

## ⚙️ 环境配置

### 1. 编辑环境变量

打开 `.env` 文件，配置以下关键信息：

```bash
# 企业认证信息（必需）
ENTERPRISE_API_KEY=your_api_key_here
ENTERPRISE_API_SECRET=your_api_secret_here
ENTERPRISE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----
your_private_key_content_here
-----END PRIVATE KEY-----"

# API配置
SAAS_API_URL=http://localhost:3000/api/external

# 区块链配置
BLOCKCHAIN_NETWORK=bsc-testnet
CHAIN_ID=97
```

### 2. 获取企业认证信息

如果您还没有企业认证信息，可以：

1. **运行企业注册示例**：
   ```bash
   npm run example:enterprise
   ```

2. **手动注册企业**：
   - 访问ZK SaaS管理后台
   - 完成企业注册流程
   - 获取API密钥和密钥对

### 3. 配置验证

运行配置验证确保设置正确：

```bash
npm run health
```

## 🎯 运行示例

### 交互式菜单（推荐）

```bash
npm start
```

这将启动交互式菜单，您可以：
- 浏览所有可用示例
- 查看配置信息
- 获取帮助信息
- 逐步运行示例

### 直接运行特定示例

```bash
# 基础集成示例
node 1-basic-integration/enterprise-registration.js  # 企业注册
node 1-basic-integration/address-generation.js       # 地址生成
node 1-basic-integration/payment-order.js           # 支付订单
node 1-basic-integration/withdrawal-request.js      # 提现申请
node 1-basic-integration/query-operations.js        # 查询操作

# Webhook示例
node 1-basic-integration/webhook-simulation.js      # Webhook模拟
node 1-basic-integration/webhook-test.js            # Webhook测试

# 调试工具
node debug-api.js                                   # API调试
node debug-signature.js                             # 签名调试
node auto-test.js                                   # 自动测试
```

## 📚 示例说明

### 1. 基础集成示例

这些示例展示了ZK SaaS平台的核心功能：

- **企业注册** (`enterprise-registration.js`)
  - 注册新企业
  - 上传公钥
  - 配置Webhook
  - 验证企业状态

- **地址生成** (`address-generation.js`)
  - 单个用户地址生成/查询
  - 批量地址生成
  - 多链地址支持
  - 地址池查询
  - UID地址查询（复用生成接口）

- **支付订单** (`payment-order.js`)
  - 创建支付订单
  - 订单状态监控
  - 批量订单处理
  - 订单查询管理

- **提现申请** (`withdrawal-request.js`)
  - 创建基础提现申请
  - UUID格式修复
  - 参数验证优化
  - 简化核心功能

- **查询操作** (`query-operations.js`)
  - 企业信息查询
  - 业务数据查询
  - 统计数据查询
  - 实时状态查询

### 2. Webhook示例

展示实时通知和事件处理：

- **Webhook模拟** (`webhook-simulation.js`)
  - 模拟Webhook事件
  - 事件处理演示
  - 回调验证机制

- **Webhook测试** (`webhook-test.js`)
  - 端到端Webhook测试
  - 事件触发验证
  - 响应处理测试

### 3. 调试工具

提供开发和调试支持：

- **API调试** (`debug-api.js`)
  - API连通性测试
  - 基础功能验证
  - 错误诊断工具

- **签名调试** (`debug-signature.js`)
  - RSA签名验证
  - 认证问题诊断
  - 密钥格式检查

- **自动测试** (`auto-test.js`)
  - 自动化测试套件
  - 功能回归测试
  - 性能基准测试

## 🔧 工具和脚本

### 内置工具

```bash
node index.js           # 启动交互式菜单
node debug-api.js       # API调试工具
node debug-signature.js # 签名调试工具
node auto-test.js       # 自动测试套件
node test-state-manager.js # 状态管理测试
```

### 配置管理

```bash
# 查看当前配置
node index.js -- --config

# 验证API连通性
curl -I https://payment.zkpay.network/api/info

# 检查企业状态
cat .enterprise-state.json
```

## 🐛 故障排除

### 常见问题

1. **认证失败**
   ```
   错误: 企业认证信息未配置
   解决: 检查 .env 文件中的 ENTERPRISE_API_KEY 和 ENTERPRISE_PRIVATE_KEY
   ```

2. **网络连接问题**
   ```
   错误: API请求超时
   解决: 检查 SAAS_API_URL 配置和网络连接
   ```

3. **签名验证失败**
   ```
   错误: RSA签名验证失败
   解决: 确保私钥格式正确，时间戳在有效范围内
   ```

4. **依赖安装失败**
   ```
   错误: npm install 失败
   解决: 清除 node_modules 和 package-lock.json，重新安装
   ```

### 调试技巧

1. **启用详细日志**：
   ```bash
   LOG_LEVEL=debug npm start
   ```

2. **查看日志文件**：
   ```bash
   tail -f logs/app.log
   ```

3. **使用健康检查**：
   ```bash
   npm run health
   ```

4. **验证API连通性**：
   ```bash
   curl -I $SAAS_API_URL/health
   ```

## 📖 进阶使用

### 自定义配置

1. **创建自定义环境配置**：
   ```bash
   cp config/development.json config/custom.json
   # 编辑 custom.json
   NODE_ENV=custom npm start
   ```

2. **使用配置文件**：
   ```javascript
   const { ConfigManager } = require('./4-utilities/config-manager');
   const config = ConfigManager.load('production');
   ```

### 扩展示例

1. **创建自定义示例**：
   ```javascript
   const { BSideClient } = require('./4-utilities/api-client');
   const client = new BSideClient();
   // 您的自定义逻辑
   ```

2. **集成到现有项目**：
   ```bash
   # 复制工具类到您的项目
   cp -r 4-utilities /path/to/your/project/
   ```

### 生产环境部署

1. **生产环境配置**：
   ```bash
   NODE_ENV=production npm start
   ```

2. **安全注意事项**：
   - 使用环境变量存储敏感信息
   - 启用HTTPS
   - 定期轮换API密钥
   - 监控API调用

## 📞 获取帮助

### 文档资源
- 📖 [API文档](https://docs.zkpay.com)
- 🎓 [开发者指南](https://docs.zkpay.com/guides)
- 📋 [最佳实践](https://docs.zkpay.com/best-practices)

### 社区支持
- 💬 [开发者社区](https://community.zkpay.com)
- 🐛 [问题反馈](https://github.com/zkpay/issues)
- 📧 [技术支持](mailto:support@zkpay.com)

### 示例更新
- 🔄 定期检查更新：`git pull origin main`
- 📦 更新依赖：`npm update`
- 🆕 查看更新日志：`CHANGELOG.md`

## 🎉 下一步

恭喜！您已经成功设置了ZK SaaS B端集成示例环境。现在您可以：

1. **探索基础示例**：从企业注册开始，逐步了解各项功能
2. **尝试高级功能**：配置自动归集、Webhook等高级特性
3. **运行完整工作流**：体验真实业务场景的集成方案
4. **自定义开发**：基于示例代码开发您自己的集成方案

祝您使用愉快！如有任何问题，请随时联系我们的技术支持团队。

---

**最后更新**: 2025年1月21日  
**版本**: v1.0.0  
**维护者**: ZK SaaS 开发团队
