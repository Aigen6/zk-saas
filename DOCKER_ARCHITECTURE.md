# ZK SaaS Docker 架构设计

本文档详细说明ZK SaaS平台的Docker化架构设计，包括共享基础设施与独立应用服务的分层部署方案。

## 🏗️ 架构概览

### 设计原则

我们采用**混合架构**设计，将服务分为两层：

1. **基础设施层** - 共享的数据存储和消息服务
2. **应用服务层** - 独立的业务逻辑服务

这种设计平衡了资源效率和服务隔离的需求。

## 📊 架构图

```
┌─────────────────────────────────────────────────────────────┐
│                        应用服务层                              │
├─────────────────┬─────────────────┬─────────────────────────┤
│   SaaS API      │  Block Scanner  │     ZKVM Service        │
│   (Port 3000)   │   (Internal)    │    (Port 8081)          │
├─────────────────┼─────────────────┼─────────────────────────┤
│  Web Frontend   │   Admin Panel   │    Monitoring UI        │
│   (Port 3002)   │   (Port 3003)   │    (Port 3001)          │
└─────────────────┴─────────────────┴─────────────────────────┘
                           │
                    zk-services network
                           │
┌─────────────────────────────────────────────────────────────┐
│                      基础设施层                               │
├─────────────────┬─────────────────┬─────────────────────────┤
│   PostgreSQL    │      Redis      │        NATS             │
│   (Port 5432)   │   (Port 6379)   │   (Ports 4222/8222)     │
├─────────────────┼─────────────────┼─────────────────────────┤
│   Prometheus    │     Grafana     │       Nginx             │
│   (Port 9090)   │   (Port 3001)   │   (Ports 80/443)        │
└─────────────────┴─────────────────┴─────────────────────────┘
                           │
                  zk-infrastructure network
```

## 🔧 服务组件

### 基础设施服务 (`docker-compose.infrastructure.yml`)

#### 核心数据服务
- **PostgreSQL 15**: 主数据库，存储所有业务数据
- **Redis 7**: 缓存层，会话存储，临时数据
- **NATS 2.10**: 统一消息队列，基于zkpay项目规范，通过主题分离避免服务间消息冲突

#### 监控服务 (可选)
- **Prometheus**: 指标收集和存储
- **Grafana**: 监控仪表板和告警
- **Nginx**: 反向代理和负载均衡

### 应用服务 (`docker-compose.services.yml`)

#### 核心业务服务
- **SaaS API**: 主要的REST API服务
- **Block Scanner**: 区块链扫描服务
- **ZKVM Service**: 零知识证明服务

#### 前端服务 (可选)
- **Web Frontend**: 用户界面
- **Admin Panel**: 管理后台

## 🌐 网络架构

### 网络分层

```
┌─────────────────────────────────────────────────────────────┐
│                    zk-external                              │
│                  (外部访问网络)                               │
└─────────────────────┬───────────────────────────────────────┘
                      │
┌─────────────────────┴───────────────────────────────────────┐
│                  zk-services                                │
│                 (应用服务网络)                                │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────────────────┐ │
│  │ SaaS API    │ │Block Scanner│ │    ZKVM Service         │ │
│  └─────────────┘ └─────────────┘ └─────────────────────────┘ │
└─────────────────────┬───────────────────────────────────────┘
                      │
┌─────────────────────┴───────────────────────────────────────┐
│                zk-infrastructure                            │
│                (基础设施网络)                                 │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────────────────┐ │
│  │ PostgreSQL  │ │    Redis    │ │        NATS             │ │
│  └─────────────┘ └─────────────┘ └─────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

### 网络配置

- **zk-infrastructure**: 基础设施服务内部网络 (172.20.0.0/16)
- **zk-services**: 应用服务内部网络 (172.21.0.0/16)
- **zk-external**: 外部访问网络

## 📦 数据持久化

### 数据卷策略

```
基础设施数据卷:
├── zk-infrastructure-postgres-data  # PostgreSQL数据
├── zk-infrastructure-redis-data     # Redis数据
├── zk-infrastructure-nats-data      # NATS JetStream数据
├── zk-infrastructure-prometheus-data # Prometheus指标数据
└── zk-infrastructure-grafana-data   # Grafana配置数据

应用服务数据卷:
├── zk-saas-app-data                 # SaaS应用数据
├── zk-scanner-data                  # 扫描器数据
└── zk-zkvm-data                     # ZKVM证明数据
```

## 🚀 部署方案

### 方案对比

| 特性 | 共享基础设施 | 独立部署 | 混合架构 (推荐) |
|------|-------------|----------|----------------|
| 资源效率 | ⭐⭐⭐⭐⭐ | ⭐⭐ | ⭐⭐⭐⭐ |
| 服务隔离 | ⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ |
| 运维复杂度 | ⭐⭐⭐⭐⭐ | ⭐⭐ | ⭐⭐⭐⭐ |
| 扩展性 | ⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ |
| 数据一致性 | ⭐⭐⭐⭐⭐ | ⭐⭐ | ⭐⭐⭐⭐⭐ |

### 推荐部署流程

#### 1. 环境准备
```bash
# 复制环境变量文件
cp env.docker.example .env

# 编辑配置
vim .env
```

#### 2. 启动基础设施
```bash
# 启动基础设施服务
./docker-manager.sh start infrastructure

# 等待服务就绪
./docker-manager.sh health
```

#### 3. 启动应用服务
```bash
# 启动所有应用服务
./docker-manager.sh start services

# 或启动特定服务
./docker-manager.sh start services --profile=scanner
```

#### 4. 验证部署
```bash
# 查看服务状态
./docker-manager.sh status

# 查看日志
./docker-manager.sh logs all --follow
```

## 🔧 管理操作

### 常用命令

```bash
# 服务管理
./docker-manager.sh start all           # 启动所有服务
./docker-manager.sh stop services       # 停止应用服务
./docker-manager.sh restart infrastructure  # 重启基础设施

# 监控和调试
./docker-manager.sh status              # 查看服务状态
./docker-manager.sh health              # 健康检查
./docker-manager.sh logs services       # 查看应用日志

# 维护操作
./docker-manager.sh clean               # 清理所有服务和数据
```

### 服务发现

应用服务通过以下方式连接基础设施：

```yaml
# 在应用服务中的连接配置
environment:
  DB_HOST: zk-infrastructure-postgres    # PostgreSQL
  REDIS_HOST: zk-infrastructure-redis   # Redis
  NATS_URL: nats://zk-infrastructure-nats:4222  # NATS
```

## 🔒 安全考虑

### 网络安全
- 基础设施网络与外部隔离
- 应用服务通过内部网络访问基础设施
- 只有必要的端口暴露到外部

### 数据安全
- 数据库密码通过环境变量配置
- 生产环境使用Docker Secrets
- SSL/TLS加密外部通信

### 访问控制
- 容器以非root用户运行
- 资源限制防止资源耗尽
- 健康检查确保服务可用性

## 📈 扩展策略

### 水平扩展

```bash
# 扩展SaaS API服务
docker-compose -f docker-compose.services.yml up -d --scale saas-api=3

# 扩展Block Scanner
docker-compose -f docker-compose.services.yml up -d --scale block-scanner=2
```

### 垂直扩展

通过修改`docker-compose.yml`中的资源限制：

```yaml
deploy:
  resources:
    limits:
      memory: 4G      # 增加内存限制
      cpus: '2.0'     # 增加CPU限制
```

### 集群部署

使用Docker Swarm或Kubernetes进行集群部署：

```bash
# Docker Swarm部署
docker stack deploy -c docker-compose.infrastructure.yml zk-infrastructure
docker stack deploy -c docker-compose.services.yml zk-services
```

## 🔍 监控和日志

### 监控指标

- **基础设施指标**: CPU、内存、磁盘、网络
- **应用指标**: 请求量、响应时间、错误率
- **业务指标**: 交易量、用户活跃度、系统健康度

### 日志管理

```bash
# 日志文件位置
logs/
├── saas/           # SaaS API日志
├── scanner/        # 扫描器日志
├── zkvm/           # ZKVM服务日志
└── nginx/          # Nginx访问日志
```

### 告警配置

- 服务不可用告警
- 资源使用率告警
- 错误率阈值告警
- 业务异常告警

## 🛠️ 故障排除

### 常见问题

#### 1. 基础设施服务启动失败
```bash
# 检查端口占用
netstat -tulpn | grep :5432

# 查看容器日志
docker logs zk-infrastructure-postgres
```

#### 2. 应用服务连接失败
```bash
# 检查网络连接
docker exec zk-saas-api ping zk-infrastructure-postgres

# 验证环境变量
docker exec zk-saas-api env | grep DB_
```

#### 3. 数据持久化问题
```bash
# 检查数据卷
docker volume ls | grep zk-

# 备份数据
docker run --rm -v zk-infrastructure-postgres-data:/data -v $(pwd):/backup alpine tar czf /backup/postgres-backup.tar.gz /data
```

## 📚 最佳实践

### 开发环境
- 使用本地数据卷进行快速开发
- 启用详细日志进行调试
- 使用热重载加速开发

### 测试环境
- 使用独立的数据库实例
- 启用所有监控服务
- 模拟生产环境配置

### 生产环境
- 使用外部数据库服务（如RDS）
- 启用SSL/TLS加密
- 配置自动备份和恢复
- 使用容器编排平台（Kubernetes）

---

这种架构设计为ZK SaaS平台提供了灵活、可扩展、易维护的Docker化部署方案，既保证了资源效率，又确保了服务的独立性和可靠性。
