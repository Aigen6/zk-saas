# ZK SaaS Docker 部署指南

本文档介绍如何使用Docker构建和部署ZK SaaS服务。

## 📋 目录结构

```
zk_saas/
├── build-docker.sh          # Docker镜像构建脚本
├── deploy.sh                # 快速部署脚本
├── docker-compose.yml       # 开发/测试环境配置
├── docker-compose.prod.yml  # 生产环境配置
├── nginx.conf               # Nginx反向代理配置
├── saas/                    # SaaS服务源代码
└── DOCKER_DEPLOYMENT.md     # 本文档
```

## 🚀 快速开始

### 1. 构建Docker镜像

```bash
# 构建开发环境镜像
./build-docker.sh dev latest

# 构建生产环境镜像
./build-docker.sh prod v1.0.0

# 构建并推送到镜像仓库
./build-docker.sh prod latest --push --registry=your-registry.com
```

### 2. 快速部署

```bash
# 开发环境一键部署
./deploy.sh dev deploy

# 生产环境部署
./deploy.sh prod deploy

# 查看服务状态
./deploy.sh dev status
```

## 🔧 详细使用说明

### Docker镜像构建

`build-docker.sh` 脚本提供了完整的镜像构建功能：

#### 基本用法

```bash
./build-docker.sh [环境] [版本] [选项]
```

#### 参数说明

**环境类型：**
- `dev` - 开发环境（默认）
- `test` - 测试环境  
- `prod` - 生产环境

**版本标记：**
- `latest` - 最新版本（默认）
- `v1.0.0` - 指定版本号
- `auto` - 自动生成时间戳版本

**构建选项：**
- `--push` - 构建完成后推送到镜像仓库
- `--no-cache` - 不使用Docker缓存
- `--registry=URL` - 指定镜像仓库地址
- `--platform=ARCH` - 指定目标平台
- `--clean` - 构建前清理旧镜像

#### 构建示例

```bash
# 基础构建
./build-docker.sh dev latest

# 生产环境构建并推送
./build-docker.sh prod v1.0.0 --push

# 多平台构建
./build-docker.sh prod latest --platform=linux/amd64,linux/arm64

# 使用私有仓库
./build-docker.sh prod v1.0.0 --push --registry=registry.example.com

# 清理旧镜像后构建
./build-docker.sh prod latest --clean --no-cache
```

### 服务部署

`deploy.sh` 脚本提供了完整的部署管理功能：

#### 基本用法

```bash
./deploy.sh [环境] [操作]
```

#### 操作类型

- `start` - 启动服务（默认）
- `stop` - 停止服务
- `restart` - 重启服务
- `deploy` - 完整部署（构建+启动）
- `status` - 查看服务状态
- `logs` - 查看服务日志
- `clean` - 清理服务和数据

#### 部署示例

```bash
# 开发环境
./deploy.sh dev start          # 启动开发环境
./deploy.sh dev logs           # 查看日志
./deploy.sh dev restart        # 重启服务

# 测试环境
./deploy.sh test deploy        # 完整部署测试环境
./deploy.sh test status        # 查看状态

# 生产环境
./deploy.sh prod deploy        # 完整部署生产环境
./deploy.sh prod stop          # 停止生产环境
```

## 🏗️ 环境配置

### 开发环境

使用 `docker-compose.yml` 配置，包含：

- **SaaS API服务** - 端口3000
- **PostgreSQL数据库** - 端口5432
- **Redis缓存** - 端口6379
- **NATS消息队列** - 端口4222

```bash
# 启动开发环境
docker-compose up -d

# 查看服务状态
docker-compose ps

# 查看日志
docker-compose logs -f saas-api
```

### 生产环境

使用 `docker-compose.prod.yml` 配置，额外包含：

- **Nginx反向代理** - 端口80/443
- **Prometheus监控** - 端口9090
- **Grafana仪表板** - 端口3001
- **安全配置和资源限制**

```bash
# 启动生产环境
docker-compose -f docker-compose.prod.yml up -d

# 启动包含监控的完整环境
docker-compose -f docker-compose.prod.yml --profile monitoring up -d
```

## 🔐 生产环境安全配置

### 密钥管理

生产环境使用Docker Secrets管理敏感信息：

```bash
# 创建密钥目录
mkdir -p secrets

# 创建必要的密钥文件
echo "your-postgres-password" > secrets/postgres_password.txt
echo "your-jwt-secret" > secrets/jwt_secret.txt
# ... 其他密钥文件
```

### 必需的密钥文件

```
secrets/
├── postgres_password.txt          # PostgreSQL密码
├── redis_password.txt             # Redis密码
├── jwt_secret.txt                 # JWT密钥
├── system_private_key.pem         # 系统RSA私钥
├── system_public_key.pem          # 系统RSA公钥
├── admin_public_key.pem           # 管理员公钥
├── deployer_eth_private_key.txt   # 以太坊部署私钥
├── deployer_bsc_private_key.txt   # BSC部署私钥
├── operator_eth_private_key.txt   # 以太坊操作私钥
├── operator_bsc_private_key.txt   # BSC操作私钥
└── grafana_password.txt           # Grafana密码
```

### SSL证书配置

```bash
# 创建SSL目录
mkdir -p ssl

# 放置SSL证书
cp your-cert.pem ssl/cert.pem
cp your-key.pem ssl/key.pem
```

## 📊 监控和日志

### 服务监控

- **健康检查**: `http://localhost:3000/api/health`
- **Prometheus指标**: `http://localhost:9090`
- **Grafana仪表板**: `http://localhost:3001`

### 日志管理

```bash
# 查看API服务日志
docker-compose logs -f saas-api

# 查看数据库日志
docker-compose logs -f postgres

# 查看所有服务日志
docker-compose logs -f
```

### 日志文件位置

```
logs/
├── combined.log              # 应用综合日志
├── error.log                 # 错误日志
├── saas.log                  # SaaS服务日志
└── nginx/                    # Nginx日志目录
    ├── access.log
    └── error.log
```

## 🔧 故障排除

### 常见问题

#### 1. 端口冲突

```bash
# 检查端口占用
netstat -tulpn | grep :3000

# 修改端口配置
# 编辑 docker-compose.yml 中的端口映射
```

#### 2. 数据库连接失败

```bash
# 检查数据库容器状态
docker-compose ps postgres

# 查看数据库日志
docker-compose logs postgres

# 重启数据库服务
docker-compose restart postgres
```

#### 3. 镜像构建失败

```bash
# 清理Docker缓存
docker system prune -f

# 重新构建（不使用缓存）
./build-docker.sh dev latest --no-cache
```

#### 4. 服务启动超时

```bash
# 增加健康检查等待时间
# 编辑 docker-compose.yml 中的 healthcheck 配置

# 手动检查服务状态
curl -f http://localhost:3000/api/health
```

### 调试命令

```bash
# 进入容器调试
docker exec -it zk-saas-api-prod bash

# 查看容器资源使用
docker stats

# 查看容器详细信息
docker inspect zk-saas-api-prod

# 查看网络配置
docker network ls
docker network inspect zk-saas-network
```

## 🚀 性能优化

### 资源配置

生产环境已配置合理的资源限制：

```yaml
deploy:
  resources:
    limits:
      memory: 2G
      cpus: '2.0'
    reservations:
      memory: 1G
      cpus: '1.0'
```

### 扩展部署

```bash
# 水平扩展API服务
docker-compose -f docker-compose.prod.yml up -d --scale saas-api=3

# 使用Docker Swarm集群部署
docker stack deploy -c docker-compose.prod.yml zk-saas
```

## 📚 相关文档

- [SaaS API文档](./paymaster-api.md)
- [B端集成示例](./b-side-examples/)
- [系统架构文档](./saas/CODE_ARCHITECTURE.md)

## 🆘 技术支持

如遇到部署问题，请：

1. 查看服务日志：`./deploy.sh [env] logs`
2. 检查服务状态：`./deploy.sh [env] status`
3. 参考故障排除章节
4. 联系技术支持团队

---

**注意**: 生产环境部署前请确保所有密钥文件已正确配置，并进行充分的安全测试。
