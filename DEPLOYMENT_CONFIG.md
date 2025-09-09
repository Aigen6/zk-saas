# ZK SaaS 部署配置指南

## 🚀 Docker镜像信息

- **镜像名称**: `ploto/zk-saas-api:zkpay`
- **架构**: `linux/amd64`
- **大小**: 93.3MB
- **包含**: SaaS API服务 + ZK SDK依赖

## 📋 必需的配置

### 1. 环境变量配置

创建 `.env` 文件，包含以下必需配置：

```bash
# 基础服务配置
NODE_ENV=production
PORT=3000
HOST=0.0.0.0

# 数据库配置 (必需)
DB_HOST=postgres
DB_PORT=5432
DB_NAME=paymaster_saas
DB_USER=postgres
DB_PASSWORD=your_secure_password
DB_SSL=false

# Redis配置 (必需)
REDIS_HOST=redis
REDIS_PORT=6379
REDIS_PASSWORD=
REDIS_DB=0

# JWT配置 (必需)
JWT_SECRET=your_very_secure_jwt_secret_here_change_in_production
JWT_EXPIRES_IN=24h

# 区块链RPC配置 (必需)
ETHEREUM_RPC_URL=https://eth-mainnet.g.alchemy.com/v2/your-api-key
BSC_RPC_URL=https://bsc-dataseed.binance.org/
TRON_RPC_URL=https://api.trongrid.io
BITCOIN_RPC_URL=https://blockstream.info/api

# 日志配置
LOG_LEVEL=info
LOG_FILE_PATH=/app/logs
```

### 2. 密钥文件配置 (必需)

需要在 `./keys/` 目录下创建以下密钥文件：

```bash
keys/
├── system_private_key.pem     # 系统RSA私钥
├── system_public_key.pem      # 系统RSA公钥
└── admin_public_key.pem       # 管理员公钥
```

### 3. 区块链私钥配置 (可选，用于自动部署)

```bash
# 以太坊部署配置
SAAS_DEPLOYER_ETH_PRIVATE_KEY=your_eth_deployer_private_key
MASTER_OPERATOR_ETH_PRIVATE_KEY=your_eth_master_operator_private_key

# BSC部署配置
SAAS_DEPLOYER_BSC_PRIVATE_KEY=your_bsc_deployer_private_key
MASTER_OPERATOR_BSC_PRIVATE_KEY=your_bsc_master_operator_private_key
```

## 🐳 Docker Compose 部署

### 完整的 docker-compose.yml

```yaml
version: '3.8'

services:
  # PostgreSQL 数据库
  postgres:
    image: postgres:15-alpine
    container_name: zk-saas-postgres
    restart: unless-stopped
    environment:
      POSTGRES_DB: paymaster_saas
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: your_secure_password
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    networks:
      - zk-saas-network

  # Redis 缓存
  redis:
    image: redis:7-alpine
    container_name: zk-saas-redis
    restart: unless-stopped
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data
    networks:
      - zk-saas-network

  # ZK SaaS API 服务
  saas-api:
    image: ploto/zk-saas-api:zkpay
    container_name: zk-saas-api
    restart: unless-stopped
    ports:
      - "3000:3000"
    environment:
      NODE_ENV: production
      PORT: 3000
      HOST: 0.0.0.0
      
      # 数据库配置
      DB_HOST: postgres
      DB_PORT: 5432
      DB_NAME: paymaster_saas
      DB_USER: postgres
      DB_PASSWORD: your_secure_password
      DB_SSL: false
      
      # Redis配置
      REDIS_HOST: redis
      REDIS_PORT: 6379
      REDIS_PASSWORD: ""
      REDIS_DB: 0
      
      # JWT配置
      JWT_SECRET: "your_very_secure_jwt_secret_here_change_in_production"
      JWT_EXPIRES_IN: 24h
      
      # 区块链RPC配置
      ETHEREUM_RPC_URL: https://eth-mainnet.g.alchemy.com/v2/your-api-key
      BSC_RPC_URL: https://bsc-dataseed.binance.org/
      TRON_RPC_URL: https://api.trongrid.io
      BITCOIN_RPC_URL: https://blockstream.info/api
      
      # 日志配置
      LOG_LEVEL: info
      LOG_FILE_PATH: /app/logs
      
    volumes:
      # 日志目录
      - ./logs:/app/logs
      # 密钥目录 (必需)
      - ./keys:/app/keys:ro
    networks:
      - zk-saas-network
    depends_on:
      - postgres
      - redis

networks:
  zk-saas-network:
    driver: bridge

volumes:
  postgres_data:
  redis_data:
```

## 🔐 密钥生成

### 生成RSA密钥对

```bash
# 创建密钥目录
mkdir -p keys

# 生成系统私钥
openssl genrsa -out keys/system_private_key.pem 2048

# 生成系统公钥
openssl rsa -in keys/system_private_key.pem -pubout -out keys/system_public_key.pem

# 生成管理员密钥对 (如果需要)
openssl genrsa -out keys/admin_private_key.pem 2048
openssl rsa -in keys/admin_private_key.pem -pubout -out keys/admin_public_key.pem

# 设置权限
chmod 600 keys/*.pem
```

## 🚀 启动步骤

### 1. 准备配置文件

```bash
# 1. 创建密钥文件
mkdir -p keys logs
# 生成RSA密钥对 (见上面的命令)

# 2. 创建环境变量文件
cp .env.example .env
# 编辑 .env 文件，填入实际配置

# 3. 创建docker-compose.yml
# 使用上面提供的完整配置
```

### 2. 启动服务

```bash
# 启动所有服务
docker-compose up -d

# 查看服务状态
docker-compose ps

# 查看日志
docker-compose logs -f saas-api
```

### 3. 验证服务

```bash
# 健康检查
curl http://localhost:3000/api/health

# API信息
curl http://localhost:3000/api/info

# Swagger文档
open http://localhost:3000/api-docs
```

## 🔧 高级配置

### 定时任务配置

```bash
# 启用/禁用定时任务
SCHEDULER_ENABLED=true

# 定时任务间隔配置
BALANCE_SCAN_INTERVAL=600      # 余额扫描间隔(秒)
TRANSFER_EXEC_INTERVAL=120     # 转账执行间隔(秒)
WEBHOOK_RETRY_INTERVAL=30      # Webhook重试间隔(秒)

# 手动模式 (不自动运行定时任务)
SCHEDULER_MANUAL_MODE=false
```

### 监控配置

```bash
# 启用指标收集
METRICS_ENABLED=true

# 健康检查间隔
HEALTH_CHECK_INTERVAL=30000
```

## 📊 端口说明

| 服务 | 端口 | 描述 |
|------|------|------|
| SaaS API | 3000 | 主API服务 |
| PostgreSQL | 5432 | 数据库 |
| Redis | 6379 | 缓存服务 |

## 🔍 故障排查

### 常见问题

1. **密钥文件不存在**
   ```bash
   # 检查密钥文件
   ls -la keys/
   # 确保文件存在且权限正确
   ```

2. **数据库连接失败**
   ```bash
   # 检查数据库服务
   docker-compose logs postgres
   # 检查连接配置
   ```

3. **Redis连接失败**
   ```bash
   # 检查Redis服务
   docker-compose logs redis
   ```

### 日志查看

```bash
# 查看API服务日志
docker-compose logs -f saas-api

# 查看所有服务日志
docker-compose logs -f

# 查看文件日志
tail -f logs/app.log
```

## 🔄 更新部署

```bash
# 拉取最新镜像
docker pull ploto/zk-saas-api:zkpay

# 重启服务
docker-compose restart saas-api

# 或者重新部署
docker-compose down
docker-compose up -d
```
