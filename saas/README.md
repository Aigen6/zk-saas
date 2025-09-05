# Paymaster SaaS API 服务

Paymaster隐私收付款系统的SaaS API服务，提供完整的企业级区块链支付解决方案。

## 功能特性

- 🔐 **API密钥认证** - 企业级API密钥管理和认证
- 🔏 **数字签名验证** - RSA-2048数字签名确保请求安全
- 🏦 **多链支持** - 支持Ethereum、BSC、TRON、Bitcoin等主流区块链
- 💰 **隐私收款** - 为每个用户生成专属钱包地址，保护隐私
- 📤 **安全提现** - 通过隐私转账技术保护资金来源
- 📦 **自动归集** - 智能资金归集策略，优化资金管理
- 🔔 **实时通知** - Webhook实时通知，确保业务及时响应
- 📊 **完整记录** - 详细的交易记录和状态查询

## 技术架构

- **Node.js + TypeScript** - 类型安全的现代JavaScript开发
- **Express.js** - 高性能Web框架
- **PostgreSQL + Sequelize** - 企业级数据库和ORM
- **Redis** - 高性能缓存和会话管理
- **Winston** - 专业日志管理
- **Swagger** - API文档自动生成

## 快速开始

### 环境要求

- Node.js >= 18.0.0
- PostgreSQL >= 12.0
- Redis >= 6.0

### 安装依赖

```bash
# 使用pnpm安装依赖（推荐）
pnpm install

# 或使用npm
npm install
```

### 环境配置

```bash
# 复制环境变量模板
cp env.example .env

# 编辑环境变量
nano .env
```

### 数据库初始化

```bash
# 运行数据库迁移
pnpm run db:migrate

# 插入种子数据
pnpm run db:seed
```

### 启动服务

```bash
# 开发模式
pnpm run dev

# 生产模式
pnpm run build
pnpm start
```

### 访问服务

- **API文档**: http://localhost:3000/api/docs
- **健康检查**: http://localhost:3000/api/external/health
- **系统信息**: http://localhost:3000/api/external/info

## API接口文档

### 接口分类

1. **配置类接口** 🔧
   - 上传企业公钥
   - 获取系统公钥
   - 配置Webhook
   - 自动归集策略配置

2. **业务类接口** 💼
   - 生成充值地址
   - 提现申请
   - 创建支付订单

3. **查询类接口** 🔍
   - 查询订单状态
   - 查询提现状态
   - 查询交易记录

### 认证方式

所有接口都需要API密钥认证，核心业务接口还需要数字签名验证：

```http
X-PAYMASTER-APIKEY: your_api_key_here
X-PAYMASTER-TIMESTAMP: 1703123456789
X-PAYMASTER-NONCE: abc123def456ghi789
X-PAYMASTER-SIGNATURE: base64-encoded-signature
```

### 数字签名

1. 将所有请求参数按字典序排序
2. 拼接为 `key1=value1&key2=value2...` 格式
3. 使用企业RSA私钥进行SHA256签名
4. 签名结果Base64编码后放入请求头

## 项目结构

```
src/
├── config/           # 配置管理
├── controllers/      # 控制器
├── database/         # 数据库迁移和种子
├── middleware/       # 中间件
├── models/           # 数据模型
├── routes/           # 路由配置
├── types/            # TypeScript类型定义
├── utils/            # 工具类
└── server.ts         # 主服务器文件
```

## 开发指南

### 代码规范

```bash
# 代码检查
pnpm run lint

# 代码格式化
pnpm run format
```

### 测试

```bash
# 运行测试
pnpm test

# 监听模式
pnpm run test:watch
```

### 构建

```bash
# TypeScript编译
pnpm run build

# 查看构建结果
ls -la dist/
```

## 部署

### Docker部署

```bash
# 构建镜像
docker build -t paymaster-saas-api .

# 运行容器
docker run -p 3000:3000 --env-file .env paymaster-saas-api
```

### 环境变量

| 变量名 | 说明 | 默认值 |
|--------|------|--------|
| NODE_ENV | 运行环境 | development |
| PORT | 服务端口 | 3000 |
| DB_HOST | 数据库主机 | localhost |
| DB_PORT | 数据库端口 | 5432 |
| REDIS_HOST | Redis主机 | localhost |
| JWT_SECRET | JWT密钥 | - |

## 安全说明

- ✅ API密钥认证和数字签名双重验证
- ✅ 请求时间戳验证防重放攻击
- ✅ Nonce去重防止重复请求
- ✅ 敏感数据加密存储
- ✅ CORS和安全头配置
- ✅ 请求频率限制

## 监控和日志

### 日志级别

- `error` - 错误日志
- `warn` - 警告日志
- `info` - 信息日志
- `debug` - 调试日志

### 日志文件

- `logs/error.log` - 错误日志
- `logs/combined.log` - 所有日志

### 健康检查

```bash
curl http://localhost:3000/api/external/health
```

## 常见问题

### Q: 如何生成RSA密钥对？

```bash
# 生成私钥
openssl genrsa -out private_key.pem 2048

# 生成公钥
openssl rsa -in private_key.pem -pubout -out public_key.pem
```

### Q: 如何计算数字签名？

参考项目中的 `CryptoUtils.buildSignatureString()` 方法。

### Q: 支持哪些区块链网络？

- Ethereum主网 (chainId: 60)
- BSC主网 (chainId: 714) 
- TRON主网 (chainId: 195)
- Bitcoin主网 (chainId: 0)

## 许可证

MIT License - 详见 [LICENSE](LICENSE) 文件

## 联系我们

- 技术支持: support@paymaster.com
- 官方网站: https://priswap.network
- 文档地址: https://docs.priswap.network

---

© 2024 ZKPay Team. All rights reserved.

