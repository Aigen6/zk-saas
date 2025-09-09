# ZK SaaS 完整部署指南

## 🎯 部署概览

本指南将帮助您将ZK SaaS系统完整部署到生产服务器上。

### 📦 部署包内容

- **Docker镜像**: `ploto/zk-saas-api:zkpay` (93.3MB, amd64架构)
- **数据库初始化**: 包含管理员、企业、合约地址等完整数据
- **配置文件**: 环境变量、密钥文件、Docker配置
- **自动化脚本**: 一键部署和验证脚本

## 🚀 快速部署（推荐）

### 1. 打包项目文件

在本地机器上执行：

```bash
# 创建部署包目录
mkdir -p ~/zk-saas-deploy

# 复制必要文件到部署包
cp -r database-init ~/zk-saas-deploy/
cp -r saas/keys ~/zk-saas-deploy/
cp .env ~/zk-saas-deploy/
cp docker-compose.yml ~/zk-saas-deploy/
cp deploy-with-database.sh ~/zk-saas-deploy/
cp verify-database.sh ~/zk-saas-deploy/
cp DATABASE_MIGRATION_GUIDE.md ~/zk-saas-deploy/
cp DEPLOYMENT_CONFIG.md ~/zk-saas-deploy/

# 创建部署包压缩文件
cd ~
tar -czf zk-saas-deploy.tar.gz zk-saas-deploy/

echo "✅ 部署包已创建: ~/zk-saas-deploy.tar.gz"
```

### 2. 上传到服务器

```bash
# 上传部署包到服务器
scp ~/zk-saas-deploy.tar.gz user@your-server:/home/user/

# 或者使用其他方式上传文件
```

### 3. 在服务器上部署

```bash
# 连接到服务器
ssh user@your-server

# 解压部署包
cd /home/user
tar -xzf zk-saas-deploy.tar.gz
cd zk-saas-deploy

# 检查文件
ls -la

# 一键部署
./deploy-with-database.sh

# 验证部署
./verify-database.sh
```

## 📋 详细部署步骤

### 步骤1: 环境准备

在服务器上安装必要软件：

```bash
# 更新系统
sudo apt update && sudo apt upgrade -y

# 安装Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker $USER

# 安装Docker Compose
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose

# 重新登录以应用Docker组权限
exit
ssh user@your-server
```

### 步骤2: 配置检查

```bash
# 检查Docker版本
docker --version
docker-compose --version

# 检查端口占用
netstat -tlnp | grep -E ':(3000|5432|6379)'

# 如果端口被占用，停止相关服务
sudo systemctl stop postgresql  # 如果有本地PostgreSQL
sudo systemctl stop redis       # 如果有本地Redis
```

### 步骤3: 配置环境变量

```bash
# 编辑环境变量文件
vim .env

# 重要配置项：
# DB_PASSWORD=your_secure_password_here
# JWT_SECRET=your_very_secure_jwt_secret_change_in_production
# ETHEREUM_RPC_URL=https://eth-mainnet.g.alchemy.com/v2/YOUR_API_KEY
# BSC_RPC_URL=https://bsc-dataseed.binance.org/
```

### 步骤4: 执行部署

```bash
# 执行一键部署脚本
./deploy-with-database.sh

# 脚本会自动：
# 1. 检查必需文件
# 2. 拉取Docker镜像
# 3. 启动数据库并初始化数据
# 4. 启动完整服务
# 5. 验证服务状态
```

### 步骤5: 验证部署

```bash
# 运行验证脚本
./verify-database.sh

# 手动验证
curl http://localhost:3000/api/health
curl http://localhost:3000/api/info

# 查看服务状态
docker-compose ps

# 查看日志
docker-compose logs -f saas-api
```

## 🔧 手动部署（高级用户）

如果需要更精细的控制，可以手动执行每个步骤：

### 1. 启动数据库

```bash
# 仅启动数据库服务
docker-compose up -d postgres redis

# 等待数据库就绪
docker-compose logs -f postgres

# 验证数据库连接
docker-compose exec postgres pg_isready -U postgres -d paymaster_saas
```

### 2. 检查数据库初始化

```bash
# 连接数据库检查表结构
docker-compose exec postgres psql -U postgres -d paymaster_saas

# 在psql中执行：
\dt                                    -- 查看所有表
SELECT COUNT(*) FROM admin_users;      -- 检查管理员数量
SELECT COUNT(*) FROM enterprises;     -- 检查企业数量
SELECT contract_address FROM global_contracts WHERE contract_type='wallet_factory';  -- 检查Factory地址
\q                                     -- 退出
```

### 3. 启动API服务

```bash
# 启动API服务
docker-compose up -d saas-api

# 查看启动日志
docker-compose logs -f saas-api

# 等待服务就绪
curl http://localhost:3000/api/health
```

## 📊 部署后配置

### 1. 访问信息

- **API服务**: http://your-server:3000
- **API文档**: http://your-server:3000/api-docs
- **健康检查**: http://your-server:3000/api/health

### 2. 管理员账户

| 用户名 | 密码 | 角色 |
|--------|------|------|
| super_admin | admin123 | 超级管理员 |
| address_approver | approver123 | 地址审批员 |
| read_only_admin | readonly123 | 只读管理员 |

### 3. 测试企业

- **企业ID**: c9f830ca-4d81-446f-8fb1-79c5a4abd537
- **API Key**: ak_e6cb101bb435dc6e3f209ad3d650afb176425175caaeaf70eb1cbd8ab9dff543

### 4. 合约地址

- **Wallet Factory**: 0x664a65Ed150F3E67b8d1E06b523435700886A940
- **支持链**: BSC主网 (ChainId: 714)

## 🔒 安全配置

### 1. 防火墙设置

```bash
# 配置防火墙（Ubuntu/Debian）
sudo ufw allow ssh
sudo ufw allow 3000/tcp  # API端口
sudo ufw --force enable

# 或者只允许特定IP访问
sudo ufw allow from YOUR_IP_ADDRESS to any port 3000
```

### 2. SSL证书配置

```bash
# 安装Certbot
sudo apt install certbot

# 获取SSL证书
sudo certbot certonly --standalone -d your-domain.com

# 配置Nginx反向代理（可选）
# 参考 nginx.conf 文件
```

### 3. 定期备份

```bash
# 创建数据库备份脚本
cat > backup-database.sh << 'EOF'
#!/bin/bash
BACKUP_DIR="/home/user/backups"
DATE=$(date +%Y%m%d_%H%M%S)
mkdir -p $BACKUP_DIR

# 备份数据库
docker-compose exec -T postgres pg_dump -U postgres paymaster_saas > $BACKUP_DIR/saas_backup_$DATE.sql

# 保留最近7天的备份
find $BACKUP_DIR -name "saas_backup_*.sql" -mtime +7 -delete

echo "数据库备份完成: $BACKUP_DIR/saas_backup_$DATE.sql"
EOF

chmod +x backup-database.sh

# 设置定时备份
crontab -e
# 添加：0 2 * * * /home/user/zk-saas-deploy/backup-database.sh
```

## 🔍 故障排查

### 常见问题

1. **端口冲突**
   ```bash
   # 检查端口占用
   sudo netstat -tlnp | grep :3000
   # 停止占用端口的服务
   sudo kill -9 PID
   ```

2. **Docker权限问题**
   ```bash
   # 添加用户到docker组
   sudo usermod -aG docker $USER
   # 重新登录
   ```

3. **数据库连接失败**
   ```bash
   # 检查数据库日志
   docker-compose logs postgres
   # 重启数据库服务
   docker-compose restart postgres
   ```

4. **API服务启动失败**
   ```bash
   # 查看详细日志
   docker-compose logs saas-api
   # 检查环境变量
   docker-compose exec saas-api env | grep DB_
   ```

### 日志查看

```bash
# 查看所有服务日志
docker-compose logs -f

# 查看特定服务日志
docker-compose logs -f saas-api
docker-compose logs -f postgres

# 查看最近的日志
docker-compose logs --tail=100 saas-api
```

## 📞 技术支持

如果遇到部署问题，请提供以下信息：

1. 服务器系统信息：`uname -a`
2. Docker版本：`docker --version`
3. 服务状态：`docker-compose ps`
4. 错误日志：`docker-compose logs saas-api`
5. 数据库状态：`./verify-database.sh`

## 🎉 部署完成

恭喜！您的ZK SaaS系统已成功部署。现在可以：

1. 使用管理员账户登录系统
2. 创建新的企业客户
3. 生成用户钱包地址
4. 处理充值和提现请求
5. 监控系统运行状态

系统已包含完整的测试数据，可以立即开始使用和测试各项功能。
