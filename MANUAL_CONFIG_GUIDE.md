# ZK SaaS 手工配置指南

## 🔧 环境变量配置说明

由于Docker Compose文件中的环境变量是硬编码的，您需要手工修改配置。

### 📝 必须修改的配置项

在服务器上解压部署包后，编辑 `docker-compose.yml` 文件：

```bash
vim docker-compose.yml
```

找到 `saas-api` 服务的 `environment` 部分，修改以下关键配置：

### 🔑 安全配置（必须修改）

```yaml
environment:
  # JWT密钥 - 必须修改为安全的随机字符串
  JWT_SECRET: "your_very_secure_jwt_secret_here_change_in_production"
  
  # 数据库密码 - 建议修改
  DB_PASSWORD: your_secure_database_password
```

同时修改 `postgres` 服务的密码：

```yaml
postgres:
  environment:
    POSTGRES_PASSWORD: your_secure_database_password  # 与上面保持一致
```

### 🌐 区块链RPC配置（可选）

如果您有自己的RPC节点，可以修改：

```yaml
environment:
  # 以太坊RPC - 如果有Alchemy API Key
  ETHEREUM_RPC_URL: https://eth-mainnet.g.alchemy.com/v2/YOUR_API_KEY
  
  # BSC RPC - 默认公共节点通常够用
  BSC_RPC_URL: https://bsc-dataseed.binance.org/
  
  # TRON RPC - 默认公共节点
  TRON_RPC_URL: https://api.trongrid.io
```

### 📋 完整的配置检查清单

在部署前，确保修改了以下配置：

- [ ] `JWT_SECRET` - 修改为安全的随机字符串（至少32位）
- [ ] `POSTGRES_PASSWORD` - 修改数据库密码（两处保持一致）
- [ ] `ETHEREUM_RPC_URL` - 如果有API Key，替换demo
- [ ] 其他RPC URL - 根据需要修改

### 🔐 生成安全密钥的方法

```bash
# 生成JWT密钥
openssl rand -base64 32

# 生成数据库密码
openssl rand -base64 16
```

### ⚠️ 重要提醒

1. **JWT_SECRET**: 这是最重要的安全配置，必须修改
2. **数据库密码**: postgres服务和saas-api服务中的密码必须一致
3. **生产环境**: 不要使用默认的demo API Key

### 🚀 修改完成后的部署

```bash
# 修改配置后，正常部署
./deploy-with-database.sh

# 验证配置
./verify-database.sh
```

## 🔍 配置验证

部署完成后，可以通过以下方式验证配置：

```bash
# 检查JWT配置是否生效
curl -H "Authorization: Bearer invalid_token" http://localhost:3000/api/info

# 检查数据库连接
docker-compose exec postgres psql -U postgres -d paymaster_saas -c "SELECT version();"

# 检查API健康状态
curl http://localhost:3000/api/health
```

## 📞 配置问题排查

如果遇到问题：

1. **JWT错误**: 检查JWT_SECRET是否正确设置
2. **数据库连接失败**: 检查两处密码是否一致
3. **API无法访问**: 检查端口3000是否被占用

```bash
# 查看详细日志
docker-compose logs -f saas-api

# 检查环境变量
docker-compose exec saas-api env | grep -E "(JWT|DB_)"
```
